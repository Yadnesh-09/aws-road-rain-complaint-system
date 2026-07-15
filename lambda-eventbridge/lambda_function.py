import os
import json
import pymysql

DB_HOST = os.environ["DB_HOST"]
DB_USER = os.environ["DB_USER"]
DB_PASSWORD = os.environ["DB_PASSWORD"]
DB_NAME = os.environ["DB_NAME"]
DB_PORT = int(os.environ.get("DB_PORT", 3306))


def server_connection():
    return pymysql.connect(
        host=DB_HOST,
        user=DB_USER,
        password=DB_PASSWORD,
        port=DB_PORT,
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=10
    )


def db_connection():
    return pymysql.connect(
        host=DB_HOST,
        user=DB_USER,
        password=DB_PASSWORD,
        database=DB_NAME,
        port=DB_PORT,
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=10
    )


def setup_database():
    conn = server_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute("CREATE DATABASE IF NOT EXISTS road_complaints_db")
        conn.commit()
    finally:
        conn.close()

    conn = db_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS complaints (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    full_name VARCHAR(100) NOT NULL,
                    phone VARCHAR(20),
                    email VARCHAR(100),
                    complaint_type VARCHAR(50) NOT NULL,
                    location VARCHAR(255) NOT NULL,
                    description TEXT NOT NULL,
                    status VARCHAR(30) DEFAULT 'OPEN',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS complaint_summary (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    total_complaints INT DEFAULT 0,
                    garbage_count INT DEFAULT 0,
                    pothole_count INT DEFAULT 0,
                    traffic_count INT DEFAULT 0,
                    streetlight_count INT DEFAULT 0,
                    summary_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                )
            """)
        conn.commit()
    finally:
        conn.close()


def lambda_handler(event, context):
    try:
        setup_database()

        conn = db_connection()
        try:
            with conn.cursor() as cursor:
                cursor.execute("SELECT COUNT(*) AS total FROM complaints")
                total = cursor.fetchone()["total"]

                cursor.execute("SELECT COUNT(*) AS count_value FROM complaints WHERE complaint_type='Garbage on roads'")
                garbage = cursor.fetchone()["count_value"]

                cursor.execute("SELECT COUNT(*) AS count_value FROM complaints WHERE complaint_type='Potholes'")
                potholes = cursor.fetchone()["count_value"]

                cursor.execute("SELECT COUNT(*) AS count_value FROM complaints WHERE complaint_type='Traffic'")
                traffic = cursor.fetchone()["count_value"]

                cursor.execute("SELECT COUNT(*) AS count_value FROM complaints WHERE complaint_type='Street light problems'")
                streetlight = cursor.fetchone()["count_value"]

                cursor.execute("""
                    INSERT INTO complaint_summary
                    (total_complaints, garbage_count, pothole_count, traffic_count, streetlight_count)
                    VALUES (%s, %s, %s, %s, %s)
                """, (total, garbage, potholes, traffic, streetlight))

            conn.commit()

        finally:
            conn.close()

        return {
            "statusCode": 200,
            "body": json.dumps({
                "message": "Summary inserted successfully",
                "total_complaints": total,
                "garbage": garbage,
                "potholes": potholes,
                "traffic": traffic,
                "streetlight": streetlight
            })
        }

    except Exception as e:
        print("ERROR:", str(e))
        return {
            "statusCode": 500,
            "body": json.dumps({
                "message": "Error in summary job",
                "error": str(e)
            })
        }