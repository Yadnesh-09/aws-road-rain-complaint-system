import json
import os

import pymysql


DB_HOST = os.environ["DB_HOST"]
DB_USER = os.environ["DB_USER"]
DB_PASSWORD = os.environ["DB_PASSWORD"]
DB_NAME = os.environ["DB_NAME"]
DB_PORT = int(os.environ.get("DB_PORT", "3306"))
ADMIN_API_KEY = os.environ["ADMIN_API_KEY"]


ALLOWED_STATUSES = {
    "OPEN",
    "VERIFIED",
    "IN_PROGRESS",
    "RESOLVED",
    "REJECTED"
}

ALLOWED_PRIORITIES = {
    "LOW",
    "MEDIUM",
    "HIGH",
    "CRITICAL"
}


def api_response(status_code, body):
    return {
        "statusCode": status_code,
        "headers": {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": (
                "Content-Type,X-Admin-Key"
            ),
            "Access-Control-Allow-Methods": (
                "GET,PATCH,OPTIONS"
            )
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


def get_header(event, header_name):
    headers = event.get("headers") or {}

    for key, value in headers.items():
        if key.lower() == header_name.lower():
            return value

    return ""


def admin_is_authorized(event):
    supplied_key = get_header(event, "x-admin-key")
    return supplied_key == ADMIN_API_KEY


def get_all_complaints():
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
            """)

            complaints = cursor.fetchall()

        return api_response(200, complaints)

    finally:
        connection.close()


def get_dashboard_stats():
    connection = database_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute("""
                SELECT
                    COUNT(*) AS total_complaints,

                    SUM(
                        complaint_type = 'Garbage on roads'
                    ) AS garbage_count,

                    SUM(
                        complaint_type = 'Potholes'
                    ) AS pothole_count,

                    SUM(
                        complaint_type = 'Traffic'
                    ) AS traffic_count,

                    SUM(
                        complaint_type =
                        'Street light problems'
                    ) AS streetlight_count,

                    SUM(status = 'OPEN') AS open_count,

                    SUM(
                        status = 'VERIFIED'
                    ) AS verified_count,

                    SUM(
                        status = 'IN_PROGRESS'
                    ) AS in_progress_count,

                    SUM(
                        status = 'RESOLVED'
                    ) AS resolved_count,

                    SUM(
                        status = 'REJECTED'
                    ) AS rejected_count,

                    SUM(
                        priority = 'CRITICAL'
                    ) AS critical_count
                FROM complaints
            """)

            stats = cursor.fetchone()

        return api_response(200, stats)

    finally:
        connection.close()


def update_complaint(complaint_id, data):
    status = data.get("status")
    priority = data.get("priority")
    assigned_department = data.get(
        "assigned_department"
    )
    admin_remarks = data.get("admin_remarks")

    if status and status not in ALLOWED_STATUSES:
        return api_response(400, {
            "message": "Invalid complaint status"
        })

    if priority and priority not in ALLOWED_PRIORITIES:
        return api_response(400, {
            "message": "Invalid complaint priority"
        })

    update_fields = []
    update_values = []

    if status:
        update_fields.append("status = %s")
        update_values.append(status)

        if status == "RESOLVED":
            update_fields.append(
                "resolved_at = CURRENT_TIMESTAMP"
            )
        else:
            update_fields.append("resolved_at = NULL")

    if priority:
        update_fields.append("priority = %s")
        update_values.append(priority)

    if assigned_department is not None:
        update_fields.append(
            "assigned_department = %s"
        )
        update_values.append(assigned_department)

    if admin_remarks is not None:
        update_fields.append("admin_remarks = %s")
        update_values.append(admin_remarks)

    if not update_fields:
        return api_response(400, {
            "message": "No fields were provided for update"
        })

    update_fields.append(
        "updated_at = CURRENT_TIMESTAMP"
    )

    update_values.append(complaint_id)

    sql = f"""
        UPDATE complaints
        SET {", ".join(update_fields)}
        WHERE id = %s
    """

    connection = database_connection()

    try:
        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT id FROM complaints WHERE id = %s",
                (complaint_id,)
            )

            if cursor.fetchone() is None:
                return api_response(404, {
                    "message": "Complaint not found"
                })

            cursor.execute(sql, tuple(update_values))

        connection.commit()

        return api_response(200, {
            "message": "Complaint updated successfully",
            "complaint_id": complaint_id
        })

    except Exception:
        connection.rollback()
        raise

    finally:
        connection.close()


def lambda_handler(event, context):
    try:
        method = (
            event.get("requestContext", {})
            .get("http", {})
            .get("method", "")
        )

        path = (
            event.get("rawPath")
            or event.get("requestContext", {})
            .get("http", {})
            .get("path", "")
        )

        if method == "OPTIONS":
            return api_response(200, {
                "message": "CORS OK"
            })

        if not admin_is_authorized(event):
            return api_response(401, {
                "message": "Unauthorized admin request"
            })

        if method == "GET" and path.endswith("/stats"):
            return get_dashboard_stats()

        if method == "GET":
            return get_all_complaints()

        if method == "PATCH":
            path_parameters = (
                event.get("pathParameters") or {}
            )

            complaint_id = path_parameters.get("id")

            if not complaint_id:
                parts = path.rstrip("/").split("/")
                complaint_id = parts[-1]

            try:
                complaint_id = int(complaint_id)
            except (TypeError, ValueError):
                return api_response(400, {
                    "message": "Invalid complaint ID"
                })

            body = event.get("body", "{}")

            if isinstance(body, str):
                data = json.loads(body)
            else:
                data = body or {}

            return update_complaint(
                complaint_id,
                data
            )

        return api_response(405, {
            "message": "Method not allowed"
        })

    except Exception as error:
        print("ERROR:", str(error))

        return api_response(500, {
            "message": "Admin server error",
            "error": str(error)
        })