import os
import sys
import io
import json
import urllib.parse
from datetime import datetime
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from pydantic import BaseModel
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.cron import CronTrigger

from dotenv import load_dotenv
import requests

from riot_client import RiotClient
from kakao_client import KakaoClient, TOKEN_FILE_PATH
from config_manager import load_config, save_config, update_last_run

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8")

load_dotenv()

REST_API_KEY = os.getenv("KAKAO_REST_API_KEY", "").strip()
CLIENT_SECRET = os.getenv("KAKAO_CLIENT_SECRET", "").strip()

scheduler = AsyncIOScheduler(timezone="Asia/Seoul")


def execute_daily_job():
    """스케줄러에 의해 호출되는 일일 전적 전송 작업"""
    config = load_config()
    if not config.get("enabled", True):
        print(f"[{datetime.now()}] 알림이 비활성화(disabled) 상태입니다.")
        return

    summoners = [s for s in config.get("summoners", []) if s.get("active", True)]
    if not summoners:
        print(f"[{datetime.now()}] 등록된 활성 소환사가 없습니다.")
        return

    hours = config.get("hours_range", 24)
    riot = RiotClient()
    kakao = KakaoClient()

    combined_messages = []
    success_count = 0

    for s in summoners:
        s_name = s.get("name")
        s_tag = s.get("tag", "KR1")
        if not s_name:
            continue
        try:
            summary = riot.get_daily_summary(s_name, s_tag, hours=hours)
            combined_messages.append(summary)
            opgg_url = f"https://www.op.gg/summoners/kr/{s_name}-{s_tag}"
            success = kakao.send_memo(text=summary, web_url=opgg_url)
            if success:
                success_count += 1
        except Exception as e:
            err_text = f"❌ [{s_name}#{s_tag}] 전적 조회/전송 실패: {e}"
            print(err_text)
            combined_messages.append(err_text)

    all_text = "\n\n".join(combined_messages)
    status_str = f"Success ({success_count}/{len(summoners)})" if success_count > 0 else "Failed"
    update_last_run(status=status_str, message=all_text)
    print(f"[{datetime.now()}] 일일 전적 알림 전송 완료: {status_str}")


def update_scheduler_job():
    """config.json의 schedule_time을 읽어 스케줄러 트리거 재설정"""
    config = load_config()
    time_str = config.get("schedule_time", "23:30")
    try:
        hour, minute = time_str.split(":")
        scheduler.remove_all_jobs()
        if config.get("enabled", True):
            scheduler.add_job(
                execute_daily_job,
                CronTrigger(hour=int(hour), minute=int(minute), timezone="Asia/Seoul"),
                id="daily_lol_summary"
            )
            print(f"[Scheduler] 스케줄 갱신 완료: 매일 {hour}:{minute} (KST)")
        else:
            print("[Scheduler] 알림 비활성화로 스케줄 등록 해제")
    except Exception as e:
        print(f"[Scheduler] 스케줄 갱신 오류: {e}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.start()
    update_scheduler_job()
    yield
    scheduler.shutdown()


app = FastAPI(title="LoL Daily Summary Dashboard", lifespan=lifespan)

# 정적 파일 마운트
static_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "static")
app.mount("/static", StaticFiles(directory=static_dir), name="static")
app.mount("/kakaolol/static", StaticFiles(directory=static_dir), name="kakaolol_static")


@app.get("/")
@app.get("/index.html")
@app.get("/kakaolol")
@app.get("/kakaolol/")
@app.get("/kakaolol/index.html")
async def serve_index():
    index_file = os.path.join(static_dir, "index.html")
    return FileResponse(index_file)


@app.get("/api/config")
@app.get("/kakaolol/api/config")
async def get_config():
    return load_config()


class ConfigUpdateModel(BaseModel):
    enabled: bool = True
    schedule_time: str = "23:30"
    hours_range: int = 24
    summoners: list = []
    last_run: str | None = None
    last_status: str | None = None
    last_message: str | None = None


@app.post("/api/config")
@app.post("/kakaolol/api/config")
async def set_config(new_config: ConfigUpdateModel):
    data = new_config.dict()
    save_config(data)
    update_scheduler_job()
    return {"status": "ok", "message": "설정이 성공적으로 저장되었습니다."}


@app.post("/api/trigger")
@app.post("/kakaolol/api/trigger")
async def trigger_now():
    """지금 즉시 전적을 수집하여 카카오톡으로 전송"""
    try:
        execute_daily_job()
        cfg = load_config()
        return {
            "status": "ok",
            "message": "카카오톡으로 전송되었습니다.",
            "last_status": cfg.get("last_status"),
            "last_message": cfg.get("last_message")
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ==========================================
# 🔑 카카오 OAuth 로그인 / 재연동 엔드포인트
# ==========================================
@app.get("/api/auth/status")
@app.get("/kakaolol/api/auth/status")
async def get_auth_status():
    """현재 카카오 토큰 상태 확인"""
    if os.path.exists(TOKEN_FILE_PATH):
        try:
            with open(TOKEN_FILE_PATH, "r", encoding="utf-8") as f:
                tokens = json.load(f)
                if tokens.get("access_token"):
                    return {"connected": True, "message": "카카오 계정이 성공적으로 연동되어 있습니다."}
        except Exception:
            pass
    return {"connected": False, "message": "카카오 계정 연동이 필요합니다."}


@app.get("/api/auth/kakao/login")
@app.get("/kakaolol/api/auth/kakao/login")
async def kakao_login_redirect(request: Request):
    """카카오 로그인 인증 URL로 리다이렉트"""
    # 현재 요청 도메인 감지 (localhost 또는 yeardayhour.duckdns.org)
    host = request.headers.get("host", "localhost:8007")
    proto = request.headers.get("x-forwarded-proto", "https" if "duckdns.org" in host else "http")
    if "duckdns.org" in host:
        redirect_uri = f"{proto}://{host}/kakaolol/oauth"
    else:
        redirect_uri = f"{proto}://{host}/oauth"

    params = {
        "client_id": REST_API_KEY,
        "redirect_uri": redirect_uri,
        "response_type": "code",
        "scope": "talk_message",
    }
    auth_url = f"https://kauth.kakao.com/oauth/authorize?{urllib.parse.urlencode(params)}"
    return RedirectResponse(auth_url)


@app.get("/oauth")
@app.get("/kakaolol/oauth")
async def kakao_oauth_callback(code: str = None, error: str = None, error_description: str = None, request: Request = None):
    """카카오 OAuth 인가 코드 콜백 처리 및 토큰 교환"""
    if error:
        return FileResponse(os.path.join(static_dir, "index.html"))

    if not code:
        raise HTTPException(status_code=400, detail="인가 코드가 없습니다.")

    host = request.headers.get("host", "localhost:8007")
    proto = request.headers.get("x-forwarded-proto", "https" if "duckdns.org" in host else "http")
    if "duckdns.org" in host:
        redirect_uri = f"{proto}://{host}/kakaolol/oauth"
    else:
        redirect_uri = f"{proto}://{host}/oauth"

    token_url = "https://kauth.kakao.com/oauth/token"
    headers = {"Content-Type": "application/x-www-form-urlencoded;charset=utf-8"}
    data = {
        "grant_type": "authorization_code",
        "client_id": REST_API_KEY,
        "redirect_uri": redirect_uri,
        "code": code,
    }
    if CLIENT_SECRET:
        data["client_secret"] = CLIENT_SECRET

    res = requests.post(token_url, headers=headers, data=data)
    if res.status_code != 200 and CLIENT_SECRET:
        # Secret 제외하고 1회 재시도
        data.pop("client_secret", None)
        res = requests.post(token_url, headers=headers, data=data)

    if res.status_code == 200:
        token_data = res.json()
        with open(TOKEN_FILE_PATH, "w", encoding="utf-8") as f:
            json.dump(token_data, f, ensure_ascii=False, indent=2)
        print("[OAuth Callback] 새 카카오 토큰 저장 완료!")
        
        # 완료 후 대시보드 메인으로 리다이렉트 (auth_success 파라미터 전달)
        if "duckdns.org" in host:
            return RedirectResponse("/kakaolol/?auth_success=true")
        return RedirectResponse("/?auth_success=true")
    else:
        print(f"[OAuth Callback Error] {res.text}")
        raise HTTPException(status_code=400, detail=f"토큰 발급 실패: {res.text}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8007, reload=True)
