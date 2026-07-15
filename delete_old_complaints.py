import getpass
import pymysql


DB_HOST = "road-complaints-db.cloc4k6a09nq.ap-south-1.rds.amazonaws.com"
DB_USER = "admin"
DB_NAME = "road_complaints_db"
DB_PORT = 3306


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
            cursor.execute("""
                SELECT COUNT(*) AS complaint_count
                FROM complaints
                WHERE image_url IS NULL
                   OR TRIM(image_url) = ''
            """)

            count = cursor.fetchone()["complaint_count"]

            print(f"\nComplaints without images: {count}")

            if count == 0:
                print("There are no old complaints to delete.")
                return

            confirmation = input(
                f"Delete these {count} complaints? Type YES to confirm: "
            )

            if confirmation != "YES":
                print("Deletion cancelled.")
                return

            cursor.execute("""
                DELETE FROM complaints
                WHERE image_url IS NULL
                   OR TRIM(image_url) = ''
            """)

            connection.commit()

            print(f"{cursor.rowcount} old complaints deleted successfully.")

    except Exception as error:
        connection.rollback()
        print("Error:", error)

    finally:
        connection.close()


if __name__ == "__main__":
     main()