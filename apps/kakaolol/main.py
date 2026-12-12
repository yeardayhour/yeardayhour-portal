import os
import sys
import time
import argparse
from datetime import datetime
import schedule
from dotenv import load_dotenv

from riot_client import RiotClient
from kakao_client import KakaoClient

load_dotenv()


def job_send_daily_summary():
    """일일 전적을 가져와 카카오톡으로 전송하는 작업 함수"""
    game_name = os.getenv("SUMMONER_NAME", "Hide on bush")
    tag_line = os.getenv("TAG_LINE", "KR1")

    print(f"\n[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] 🎮 일일 전적 수집 시작: {game_name}#{tag_line}")

    try:
        riot_client = RiotClient()
        summary_text = riot_client.get_daily_summary(game_name, tag_line, hours=24)
        
        opgg_url = f"https://www.op.gg/summoners/kr/{game_name}-{tag_line}"

        kakao_client = KakaoClient()
        success = kakao_client.send_memo(text=summary_text, web_url=opgg_url)

        if success:
            print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] ✅ 카카오톡 메시지 전송 완료!")
        else:
            print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] ❌ 카카오톡 메시지 전송 실패.")

    except Exception as e:
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] ⚠️ 작업 중 오류 발생: {e}")


def main():
    parser = argparse.ArgumentParser(description="롤 일일 전적 카카오톡 알리미")
    parser.add_argument(
        "--now",
        action="store_true",
        help="스케줄 대기 없이 즉시 1회 전적을 조회하고 카카오톡으로 전송합니다.",
    )
    args = parser.parse_args()

    if args.now:
        print("🚀 [--now 옵션 감지] 즉시 일일 전적 조회를 실행합니다...")
        job_send_daily_summary()
        return

    schedule_time = os.getenv("SCHEDULE_TIME", "23:30")
    print("=" * 60)
    print("🤖 롤 일일 전적 카카오톡 알리미가 시작되었습니다.")
    print(f"🎯 대상 소환사: {os.getenv('SUMMONER_NAME', 'Hide on bush')}#{os.getenv('TAG_LINE', 'KR1')}")
    print(f"⏰ 매일 실행 시간: {schedule_time}")
    print("=" * 60)

    # 스케줄 등록
    schedule.every().day.at(schedule_time).do(job_send_daily_summary)

    while True:
        schedule.run_pending()
        time.sleep(30)


if __name__ == "__main__":
    main()
