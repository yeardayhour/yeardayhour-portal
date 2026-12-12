import os
import sqlite3
from datetime import datetime
import pytz

KST = pytz.timezone("Asia/Seoul")
DB_PATH = os.environ.get("DB_PATH", os.path.join(os.path.dirname(__file__), "data", "couple.db"))

def get_current_kst_date() -> str:
    return datetime.now(KST).strftime("%Y-%m-%d")

def get_current_kst_datetime() -> str:
    return datetime.now(KST).strftime("%Y-%m-%d %H:%M:%S")

def get_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    conn = get_db()
    cursor = conn.cursor()

    # 1. 아낀 돈 기록 테이블
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS savings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        amount INTEGER NOT NULL,
        title TEXT NOT NULL,
        description TEXT,
        date TEXT NOT NULL,
        category TEXT DEFAULT '기타',
        author TEXT DEFAULT '우리',
        created_at TEXT NOT NULL
    );
    """)

    # 인덱스 추가 (조회 최적화)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_savings_date ON savings(date);")

    # 2. 만난 날 기록 테이블
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS meetings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        date TEXT UNIQUE NOT NULL,
        note TEXT,
        location TEXT,
        mood_icon TEXT DEFAULT '❤️',
        created_at TEXT NOT NULL
    );
    """)
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_meetings_date ON meetings(date);")

    # 3. 커플 설정 테이블 (만난 날 기준일 등)
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
    );
    """)

    # 기본 설정 주입 (2026-02-20부터 1일)
    default_settings = {
        "start_date": "2026-02-20",
        "couple_title": "동환 & 현영의 러브 다이어리 💕",
        "partner1": "동환",
        "partner2": "현영",
        "theme": "rose"
    }

    for k, v in default_settings.items():
        cursor.execute("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)", (k, v))

    conn.commit()
    conn.close()
