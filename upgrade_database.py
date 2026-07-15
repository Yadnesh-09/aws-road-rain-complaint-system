import getpass
import pymysql


DB_HOST = "road-complaints-db.cloc4k6a09nq.ap-south-1.rds.amazonaws.com"
DB_USER = "admin"
DB_NAME = "road_complaints_db"
DB_PORT = 3306


def column_exists(cursor, column_name):
    cursor.execute(
        """
        SELECT COUNT(*) AS column_count
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = %s
          AND TABLE_NAME = 'complaints'
          AND COLUMN_NAME = %s
        """,
        (DB_NAME, column_name)
    )

    return cursor.fetchone()["column_count"] > 0


def index_exists(cursor, index_name):
    cursor.execute(
        """
        SELECT COUNT(*) AS index_count
        FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = %s
          AND TABLE_NAME = 'complaints'
          AND INDEX_NAME = %s
        """,
        (DB_NAME, index_name)
    )

    return cursor.fetchone()["index_count"] > 0


def main():
    password = getpass.getpass("Enter RDS password: ")

    connection = pymysql.connect(
        host=DB_HOST,
        user=DB_USER,
        password=password,
        database=DB_NAME,
        port=DB_PORT,
        cursorclass=pymysql.cursors.DictCursor,
        connect_timeout=10
    )

    try:
        with connection.cursor() as cursor:

            columns = {
                "tracking_id": """
                    ALTER TABLE complaints
                    ADD COLUMN tracking_id VARCHAR(30) NULL
                """,

                "priority": """
                    ALTER TABLE complaints
                    ADD COLUMN priority VARCHAR(20)
                    NOT NULL DEFAULT 'MEDIUM'
                """,

                "assigned_department": """
                    ALTER TABLE complaints
                    ADD COLUMN assigned_department VARCHAR(100) NULL
                """,

                "admin_remarks": """
                    ALTER TABLE complaints
                    ADD COLUMN admin_remarks TEXT NULL
                """,

                "updated_at": """
                    ALTER TABLE complaints
                    ADD COLUMN updated_at TIMESTAMP
                    DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP
                """,

                "resolved_at": """
                    ALTER TABLE complaints
                    ADD COLUMN resolved_at TIMESTAMP NULL DEFAULT NULL
                """
            }

            for column_name, sql in columns.items():
                if not column_exists(cursor, column_name):
                    cursor.execute(sql)
                    print(f"Added column: {column_name}")
                else:
                    print(f"Column already exists: {column_name}")

            cursor.execute("""
                UPDATE complaints
                SET tracking_id = CONCAT(
                    'ROAD-',
                    YEAR(created_at),
                    '-',
                    LPAD(id, 6, '0')
                )
                WHERE tracking_id IS NULL
                   OR tracking_id = ''
            """)

            if not index_exists(cursor, "uq_complaints_tracking_id"):
                cursor.execute("""
                    ALTER TABLE complaints
                    ADD UNIQUE INDEX uq_complaints_tracking_id (tracking_id)
                """)
                print("Added unique tracking ID index.")
            else:
                print("Tracking ID index already exists.")

        connection.commit()

        print("\nDatabase upgraded successfully.")
        print("New complaint fields:")
        print("- tracking_id")
        print("- priority")
        print("- assigned_department")
        print("- admin_remarks")
        print("- updated_at")
        print("- resolved_at")

    except Exception as error:
        connection.rollback()
        print("Database upgrade failed:", error)

    finally:
        connection.close()


if __name__ == "__main__":
    main()