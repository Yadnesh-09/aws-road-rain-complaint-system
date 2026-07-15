import base64
import json
import os
import uuid
from datetime import datetime

import boto3
import pymysql


DB_HOST = os.environ["DB_HOST"]
DB_USER = os.environ["DB_USER"]
DB_PASSWORD = os.environ["DB_PASSWORD"]
DB_NAME = os.environ["DB_NAME"]
DB_PORT = int(os.environ.get("DB_PORT", "3306"))
IMAGE_BUCKET = os.environ["IMAGE_BUCKET"]

s3 = boto3.client("s3")


def api_response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "GET,POST,OPTIONS"
        },
        "body": json.dumps(body, default=str)
    }


def database_connection():
    return pymysql.connect(
        host=DB_HOST,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        port=DB_PORT,
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=10
    )


def upload_complaint_image(data):
    image_base64 = data.get("image_base64", "")
    image_name = data.get("image_name", "")

    if not image_base64:
        return ""

    if "," in image_base64:
        image_base64 = image_base64.split(",", 1)[1]

    image_bytes = base64.b64decode(image_base64)

    extension = "jpg"

    if "." in image_name:
        extension = image_name.rsplit(".", 1)[1].lower()

    allowed_extensions = ["jpg", "jpeg", "png", "webp"]

    if extension not in allowed_extensions:
        extension = "jpg"

    content_types = {
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "png": "image/png",
        "webp": "image/webp"
    }

    image_key = f"complaint-images/{uuid.uuid4()}.{extension}"

    s3.put_object(
        Bucket=IMAGE_BUCKET,
        Key=image_key,
        Body=image_bytes,
        ContentType=content_types[extension]
    )

    return (
        f"https://{IMAGE_BUCKET}.s3.ap-south-1.amazonaws.com/"
        f"{image_key}"
    )


def create_complaint(data):
    required_fields = [
        "full_name",
        "complaint_type",
        "location",
        "description"
    ]

    for field in required_fields:
        if not data.get(field):
            return api_response(
                400,
                {"message": f"{field} is required"}
            )

    allowed_types = [
        "Garbage on roads",
        "Potholes",
        "Traffic",
        "Street light problems"
    ]

    if data["complaint_type"] not in allowed_types:
        return api_response(
            400,
            {"message": "Invalid complaint type"}
        )

    image_url = upload_complaint_image(data)

    connection = database_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute("""
                INSERT INTO complaints (
                    full_name,
                    phone,
                    email,
                    complaint_type,
                    location,
                    description,
                    image_url,
                    status,
                    priority,
                    assigned_department,
                    admin_remarks
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            """, (
                data["full_name"],
                data.get("phone", ""),
                data.get("email", ""),
                data["complaint_type"],
                data["location"],
                data["description"],
                image_url,
                "OPEN",
                "MEDIUM",
                "",
                ""
            ))

            complaint_id = cursor.lastrowid

            tracking_id = (
                f"ROAD-{datetime.now().year}-"
                f"{str(complaint_id).zfill(6)}"
            )

            cursor.execute("""
                UPDATE complaints
                SET tracking_id = %s
                WHERE id = %s
            """, (
                tracking_id,
                complaint_id
            ))

        connection.commit()

        return api_response(200, {
            "message": "Complaint registered successfully",
            "complaint_id": complaint_id,
            "tracking_id": tracking_id,
            "status": "OPEN",
            "priority": "MEDIUM",
            "image_url": image_url
        })

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def get_complaints():
    connection = database_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute("""
                SELECT
                    id,
                    tracking_id,
                    full_name,
                    phone,
                    email,
                    complaint_type,
                    location,
                    description,
                    image_url,
                    status,
                    priority,
                    assigned_department,
                    admin_remarks,
                    created_at,
                    updated_at,
                    resolved_at
                FROM complaints
                ORDER BY created_at DESC
                LIMIT 100
            """)

            complaints = cursor.fetchall()

        return api_response(200, complaints)

    finally:
        connection.close()


def lambda_handler(event, context):
    try:
        method = (
            event.get("requestContext", {})
            .get("http", {})
            .get("method", "")
        )

        if method == "OPTIONS":
            return api_response(200, {"message": "CORS OK"})

        if method == "POST":
            body = event.get("body", "{}")

            if isinstance(body, str):
                data = json.loads(body)
            else:
                data = body

            return create_complaint(data)

        if method == "GET":
            return get_complaints()

        return api_response(
            405,
            {"message": "Method not allowed"}
        )

    except Exception as error:
        print("ERROR:", str(error))

        return api_response(500, {
            "message": "Server error",
            "error": str(error)
        })