import os
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from fastapi import FastAPI, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import pytz

from database import (
    init_db,
    get_db,
    get_current_kst_date,
    get_current_kst_datetime,
    KST
)
from models import (
    SavingsCreate,
    SavingsUpdate,
    MeetingToggle,
    MeetingUpdate,
    SettingsUpdate
)

app = FastAPI(
    title="Couple App API",
    description="커플 아낀 돈 & 만난 날 기록 프라이빗 웹 서비스",
    version="1.0.0"
)

# CORS 활성화
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def on_startup():
    init_db()

# --- Helper Functions ---
def get_setting(cursor, key: str, default: str = "") -> str:
    cursor.execute("SELECT value FROM settings WHERE key = ?", (key,))
    row = cursor.fetchone()
    return row["value"] if row else default

def calculate_d_day(start_date_str: str, current_date_str: str) -> int:
    try:
        start = datetime.strptime(start_date_str, "%Y-%m-%d").date()
        curr = datetime.strptime(current_date_str, "%Y-%m-%d").date()
        # "260220부터 1일" -> 당일이 1일째이므로 +1
        delta = (curr - start).days + 1
        return delta
    except Exception:
        return 0

# --- 1. Savings API (아낀 돈) ---
@app.get("/api/savings")
def get_savings(
    period: Optional[str] = Query("all", description="all, day, week, month, year"),
    target_date: Optional[str] = Query(None, description="기준일 YYYY-MM-DD"),
    category: Optional[str] = None,
    search: Optional[str] = None,
    author: Optional[str] = None
):
    base_date_str = target_date or get_current_kst_date()
    base_date = datetime.strptime(base_date_str, "%Y-%m-%d").date()

    conn = get_db()
    cursor = conn.cursor()

    query = "SELECT * FROM savings WHERE 1=1"
    params = []

    if period == "day":
        query += " AND date = ?"
        params.append(base_date_str)
    elif period == "week":
        # 이번 주 월요일 ~ 일요일
        start_of_week = base_date - timedelta(days=base_date.weekday())
        end_of_week = start_of_week + timedelta(days=6)
        query += " AND date BETWEEN ? AND ?"
        params.extend([start_of_week.strftime("%Y-%m-%d"), end_of_week.strftime("%Y-%m-%d")])
    elif period == "month":
        start_of_month = base_date.replace(day=1).strftime("%Y-%m-%d")
        # 다음달 1일 전날
        if base_date.month == 12:
            next_month = base_date.replace(year=base_date.year + 1, month=1, day=1)
        else:
            next_month = base_date.replace(month=base_date.month + 1, day=1)
        end_of_month = (next_month - timedelta(days=1)).strftime("%Y-%m-%d")
        query += " AND date BETWEEN ? AND ?"
        params.extend([start_of_month, end_of_month])
    elif period == "year":
        start_of_year = f"{base_date.year}-01-01"
        end_of_year = f"{base_date.year}-12-31"
        query += " AND date BETWEEN ? AND ?"
        params.extend([start_of_year, end_of_year])

    if category and category != "전체":
        query += " AND category = ?"
        params.append(category)

    if author and author != "all" and author != "전체":
        query += " AND author = ?"
        params.append(author)

    if search:
        query += " AND (title LIKE ? OR description LIKE ?)"
        params.extend([f"%{search}%", f"%{search}%"])

    query += " ORDER BY date DESC, id DESC"
    cursor.execute(query, params)
    rows = cursor.fetchall()

    result = [dict(row) for row in rows]
    total_amount = sum(r["amount"] for r in result)

    conn.close()
    return {
        "count": len(result),
        "total_amount": total_amount,
        "items": result
    }

@app.post("/api/savings", status_code=status.HTTP_201_CREATED)
def create_saving(payload: SavingsCreate):
    record_date = payload.date if payload.date else get_current_kst_date()
    created_at = get_current_kst_datetime()

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("""
        INSERT INTO savings (amount, title, description, date, category, author, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (
        payload.amount,
        payload.title,
        payload.description or "",
        record_date,
        payload.category or "기타",
        payload.author or "우리",
        created_at
    ))
    conn.commit()
    new_id = cursor.lastrowid
    conn.close()

    return {"id": new_id, "message": "성공적으로 기록되었습니다."}

@app.put("/api/savings/{item_id}")
def update_saving(item_id: int, payload: SavingsUpdate):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM savings WHERE id = ?", (item_id,))
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="해당 기록을 찾을 수 없습니다.")

    fields = []
    params = []
    for field, val in payload.dict(exclude_unset=True).items():
        fields.append(f"{field} = ?")
        params.append(val)

    if not fields:
        conn.close()
        return {"message": "수정할 내용이 없습니다."}

    params.append(item_id)
    cursor.execute(f"UPDATE savings SET {', '.join(fields)} WHERE id = ?", params)
    conn.commit()
    conn.close()
    return {"message": "수정 완료"}

@app.delete("/api/savings/{item_id}")
def delete_saving(item_id: int):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM savings WHERE id = ?", (item_id,))
    conn.commit()
    conn.close()
    return {"message": "삭제 완료"}

@app.get("/api/savings/stats")
def get_savings_stats():
    today_str = get_current_kst_date()
    today_date = datetime.strptime(today_str, "%Y-%m-%d").date()

    # 이번 주
    start_of_week = (today_date - timedelta(days=today_date.weekday())).strftime("%Y-%m-%d")
    end_of_week = (today_date + timedelta(days=6 - today_date.weekday())).strftime("%Y-%m-%d")

    # 이번 달
    start_of_month = today_date.replace(day=1).strftime("%Y-%m-%d")
    if today_date.month == 12:
        next_month = today_date.replace(year=today_date.year + 1, month=1, day=1)
    else:
        next_month = today_date.replace(month=today_date.month + 1, day=1)
    end_of_month = (next_month - timedelta(days=1)).strftime("%Y-%m-%d")

    # 올해
    start_of_year = f"{today_date.year}-01-01"
    end_of_year = f"{today_date.year}-12-31"

    conn = get_db()
    cursor = conn.cursor()

    # 1. 일/주/월/년/전체 총합
    cursor.execute("SELECT COALESCE(SUM(amount), 0) FROM savings WHERE date = ?", (today_str,))
    today_total = cursor.fetchone()[0]

    cursor.execute("SELECT COALESCE(SUM(amount), 0) FROM savings WHERE date BETWEEN ? AND ?", (start_of_week, end_of_week))
    week_total = cursor.fetchone()[0]

    cursor.execute("SELECT COALESCE(SUM(amount), 0) FROM savings WHERE date BETWEEN ? AND ?", (start_of_month, end_of_month))
    month_total = cursor.fetchone()[0]

    cursor.execute("SELECT COALESCE(SUM(amount), 0) FROM savings WHERE date BETWEEN ? AND ?", (start_of_year, end_of_year))
    year_total = cursor.fetchone()[0]

    cursor.execute("SELECT COALESCE(SUM(amount), 0), COUNT(id) FROM savings")
    row = cursor.fetchone()
    all_total = row[0]
    total_count = row[1]

    # 2. 파트너별 절약 집계 (동환, 현영, 함께)
    partner1 = get_setting(cursor, "partner1", "동환")
    partner2 = get_setting(cursor, "partner2", "현영")

    cursor.execute("SELECT COALESCE(SUM(amount), 0), COUNT(id) FROM savings WHERE author = ?", (partner1,))
    r_p1 = cursor.fetchone()
    p1_total, p1_count = r_p1[0], r_p1[1]

    cursor.execute("SELECT COALESCE(SUM(amount), 0), COUNT(id) FROM savings WHERE author = ?", (partner2,))
    r_p2 = cursor.fetchone()
    p2_total, p2_count = r_p2[0], r_p2[1]

    cursor.execute("SELECT COALESCE(SUM(amount), 0), COUNT(id) FROM savings WHERE author IN ('우리', '함께')")
    r_tg = cursor.fetchone()
    together_total, together_count = r_tg[0], r_tg[1]

    # 3. 카테고리별 통계
    cursor.execute("""
        SELECT category, SUM(amount) as total, COUNT(id) as cnt
        FROM savings
        GROUP BY category
        ORDER BY total DESC
    """)
    category_rows = cursor.fetchall()
    categories = []
    for r in category_rows:
        categories.append({
            "category": r["category"],
            "total": r["total"],
            "count": r["cnt"],
            "percentage": round((r["total"] / all_total * 100), 1) if all_total > 0 else 0
        })

    # 4. 최근 6개월 월별 추이
    cursor.execute("""
        SELECT strftime('%Y-%m', date) as m, SUM(amount) as total, COUNT(id) as cnt
        FROM savings
        GROUP BY m
        ORDER BY m DESC
        LIMIT 6
    """)
    monthly_rows = cursor.fetchall()
    monthly_trend = [dict(r) for r in reversed(monthly_rows)]

    # 5. 재미있는 환산 계산기 (치킨, 커피, 호캉스, 항공권 등)
    conversions = [
        {"name": "스타벅스 아메리카노 (4,500원)", "count": round(all_total / 4500, 1), "unit": "잔", "icon": "☕"},
        {"name": "황금올리브 치킨 (23,000원)", "count": round(all_total / 23000, 1), "unit": "마리", "icon": "🍗"},
        {"name": "영화 데이트 2인 팝콘세트 (35,000원)", "count": round(all_total / 35000, 1), "unit": "회", "icon": "🍿"},
        {"name": "제주도 왕복 항공권 (120,000원)", "count": round(all_total / 120000, 1), "unit": "장", "icon": "✈️"},
        {"name": "5성급 호텔 호캉스 1박 (350,000원)", "count": round(all_total / 350000, 1), "unit": "회", "icon": "🏨"},
    ]

    conn.close()

    return {
        "today_total": today_total,
        "week_total": week_total,
        "month_total": month_total,
        "year_total": year_total,
        "all_total": all_total,
        "total_count": total_count,
        "partner1_name": partner1,
        "partner1_total": p1_total,
        "partner1_count": p1_count,
        "partner2_name": partner2,
        "partner2_total": p2_total,
        "partner2_count": p2_count,
        "together_total": together_total,
        "together_count": together_count,
        "categories": categories,
        "monthly_trend": monthly_trend,
        "conversions": conversions
    }

# --- 2. Meetings API (만난 날 & 캘린더) ---
@app.get("/api/meetings")
def get_meetings(
    year: Optional[int] = None,
    month: Optional[int] = None
):
    conn = get_db()
    cursor = conn.cursor()

    if year and month:
        prefix = f"{year:04d}-{month:02d}-%"
        cursor.execute("SELECT * FROM meetings WHERE date LIKE ? ORDER BY date ASC", (prefix,))
    elif year:
        prefix = f"{year:04d}-%"
        cursor.execute("SELECT * FROM meetings WHERE date LIKE ? ORDER BY date ASC", (prefix,))
    else:
        cursor.execute("SELECT * FROM meetings ORDER BY date ASC")

    rows = cursor.fetchall()
    meetings = [dict(r) for r in rows]
    conn.close()

    return {"meetings": meetings, "count": len(meetings)}

@app.post("/api/meetings/toggle")
def toggle_meeting(payload: MeetingToggle):
    conn = get_db()
    cursor = conn.cursor()

    cursor.execute("SELECT * FROM meetings WHERE date = ?", (payload.date,))
    existing = cursor.fetchone()

    if existing and not payload.note and not payload.location:
        # 내용 없이 토글만 누른 경우: 체크 해제
        cursor.execute("DELETE FROM meetings WHERE date = ?", (payload.date,))
        conn.commit()
        conn.close()
        return {"action": "removed", "date": payload.date, "is_checked": False}
    elif existing:
        # 이미 존재하고 내용이 전달된 경우: 내용 업데이트
        cursor.execute("""
            UPDATE meetings SET note = ?, location = ?, mood_icon = ? WHERE date = ?
        """, (
            payload.note if payload.note is not None else existing["note"],
            payload.location if payload.location is not None else existing["location"],
            payload.mood_icon if payload.mood_icon is not None else existing["mood_icon"],
            payload.date
        ))
        conn.commit()
        conn.close()
        return {"action": "updated", "date": payload.date, "is_checked": True}
    else:
        # 새로 추가
        created_at = get_current_kst_datetime()
        cursor.execute("""
            INSERT INTO meetings (date, note, location, mood_icon, created_at)
            VALUES (?, ?, ?, ?, ?)
        """, (
            payload.date,
            payload.note or "",
            payload.location or "",
            payload.mood_icon or "❤️",
            created_at
        ))
        conn.commit()
        conn.close()
        return {"action": "added", "date": payload.date, "is_checked": True}

@app.put("/api/meetings/{record_date}")
def update_meeting(record_date: str, payload: MeetingUpdate):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM meetings WHERE date = ?", (record_date,))
    existing = cursor.fetchone()
    if not existing:
        conn.close()
        raise HTTPException(status_code=404, detail="해당 날짜의 기록이 없습니다.")

    cursor.execute("""
        UPDATE meetings SET note = COALESCE(?, note), location = COALESCE(?, location), mood_icon = COALESCE(?, mood_icon)
        WHERE date = ?
    """, (payload.note, payload.location, payload.mood_icon, record_date))
    conn.commit()
    conn.close()
    return {"message": "업데이트 완료"}

@app.delete("/api/meetings/{record_date}")
def delete_meeting(record_date: str):
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM meetings WHERE date = ?", (record_date,))
    conn.commit()
    conn.close()
    return {"message": "삭제 완료"}

@app.get("/api/meetings/stats")
def get_meetings_stats():
    today_str = get_current_kst_date()
    today_date = datetime.strptime(today_str, "%Y-%m-%d").date()

    conn = get_db()
    cursor = conn.cursor()

    start_date = get_setting(cursor, "start_date", "2026-02-20")
    d_day = calculate_d_day(start_date, today_str)

    # 총 만난 날수
    cursor.execute("SELECT COUNT(id) FROM meetings")
    total_meetings = cursor.fetchone()[0]

    # 이번 달 만난 날수
    month_prefix = f"{today_date.strftime('%Y-%m')}-%"
    cursor.execute("SELECT COUNT(id) FROM meetings WHERE date LIKE ?", (month_prefix,))
    month_meetings = cursor.fetchone()[0]

    # 최근 만난 5개
    cursor.execute("SELECT * FROM meetings ORDER BY date DESC LIMIT 5")
    recent = [dict(r) for r in cursor.fetchall()]

    # 주요 기념일 D-Day 계산
    # 기준일 start_date로부터 50일, 100일, 200일, 300일, 365일(1주년), 500일, 700일, 1000일
    start_dt = datetime.strptime(start_date, "%Y-%m-%d").date()
    milestone_days = [50, 100, 200, 300, 365, 500, 730, 1000]
    milestones = []
    for day in milestone_days:
        target_dt = start_dt + timedelta(days=day - 1)
        remaining = (target_dt - today_date).days
        name = "1주년" if day == 365 else ("2주년" if day == 730 else f"D+{day}")
        milestones.append({
            "days": day,
            "title": name,
            "target_date": target_dt.strftime("%Y-%m-%d"),
            "remaining_days": remaining,
            "is_past": remaining < 0,
            "is_today": remaining == 0
        })

    # 만남 비율 (D-day 대비 실제 만난 일수)
    meeting_rate = round((total_meetings / d_day * 100), 1) if d_day > 0 else 0

    conn.close()

    return {
        "start_date": start_date,
        "today_date": today_str,
        "d_day": d_day,
        "total_meetings": total_meetings,
        "month_meetings": month_meetings,
        "meeting_rate": meeting_rate,
        "recent_meetings": recent,
        "milestones": milestones
    }

# --- 3. Settings API ---
@app.get("/api/settings")
def get_settings():
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute("SELECT key, value FROM settings")
    rows = cursor.fetchall()
    settings_dict = {r["key"]: r["value"] for r in rows}
    conn.close()
    return settings_dict

@app.put("/api/settings")
def update_settings(payload: SettingsUpdate):
    conn = get_db()
    cursor = conn.cursor()
    for k, v in payload.dict(exclude_unset=True).items():
        if v is not None:
            cursor.execute("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)", (k, v))
    conn.commit()
    conn.close()
    return {"message": "설정이 저장되었습니다."}

# --- 4. 정적 파일 (Frontend) 서빙 ---
STATIC_DIR = os.path.join(os.path.dirname(__file__), "static")
if os.path.exists(STATIC_DIR):
    app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")

    @app.get("/")
    def serve_index():
        return FileResponse(os.path.join(STATIC_DIR, "index.html"))

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        file_path = os.path.join(STATIC_DIR, full_path)
        if os.path.isfile(file_path):
            return FileResponse(file_path)
        return FileResponse(os.path.join(STATIC_DIR, "index.html"))
