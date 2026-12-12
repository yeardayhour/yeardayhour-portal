import os
import json

CONFIG_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "config.json")

DEFAULT_CONFIG = {
    "enabled": True,
    "schedule_time": "23:30",
    "hours_range": 24,
    "summoners": [
        {
            "id": "summoner_1",
            "name": "Hide on bush",
            "tag": "KR1",
            "active": True
        }
    ],
    "last_run": None,
    "last_status": "Ready",
    "last_message": "설정이 준비되었습니다."
}


def load_config() -> dict:
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                data = json.load(f)
                # 기본 키 누락 방지 병합
                merged = DEFAULT_CONFIG.copy()
                merged.update(data)
                return merged
        except Exception as e:
            print(f"[ConfigManager] 설정 로드 오류: {e}")
    return DEFAULT_CONFIG.copy()


def save_config(config_data: dict):
    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(config_data, f, ensure_ascii=False, indent=2)


def update_last_run(status: str, message: str):
    from datetime import datetime
    config = load_config()
    config["last_run"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    config["last_status"] = status
    config["last_message"] = message
    save_config(config)
