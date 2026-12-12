import os
import json
import time
import requests
from dotenv import load_dotenv

load_dotenv()

TOKEN_FILE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kakao_tokens.json")


class KakaoClient:
    def __init__(self, rest_api_key: str = None, client_secret: str = None, token_file: str = TOKEN_FILE_PATH):
        self.rest_api_key = rest_api_key or os.getenv("KAKAO_REST_API_KEY")
        self.client_secret = client_secret or os.getenv("KAKAO_CLIENT_SECRET")
        self.token_file = token_file
        self.tokens = self._load_tokens()

    def _load_tokens(self) -> dict:
        """저장된 토큰 파일 불러오기"""
        if os.path.exists(self.token_file):
            try:
                with open(self.token_file, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception as e:
                print(f"[KakaoClient] 토큰 파일 로드 실패: {e}")
        return {}

    def _save_tokens(self, token_data: dict):
        """토큰 파일 저장"""
        self.tokens.update(token_data)
        with open(self.token_file, "w", encoding="utf-8") as f:
            json.dump(self.tokens, f, ensure_ascii=False, indent=2)

    def refresh_access_token(self) -> str:
        """Refresh Token을 이용해 새로운 Access Token 발급 및 저장"""
        refresh_token = self.tokens.get("refresh_token")
        if not refresh_token:
            raise ValueError(
                "Refresh Token이 없습니다. 먼저 kakao_auth_helper.py를 실행하여 인증을 진행해주세요."
            )

        url = "https://kauth.kakao.com/oauth/token"
        data = {
            "grant_type": "refresh_token",
            "client_id": self.rest_api_key,
            "refresh_token": refresh_token,
        }
        if self.client_secret:
            data["client_secret"] = self.client_secret
        response = requests.post(url, data=data)
        res_json = response.json()

        if response.status_code == 200:
            # 신규 access_token 저장 (만약 새 refresh_token도 발급되었으면 함께 갱신)
            self._save_tokens(res_json)
            print("[KakaoClient] Access Token이 성공적으로 갱신되었습니다.")
            return res_json["access_token"]
        else:
            error_msg = res_json.get("error_description", res_json.get("error", "알 수 없는 오류"))
            raise RuntimeError(f"카카오 토큰 갱신 실패: {error_msg}")

    def send_memo(self, text: str, web_url: str = "https://www.op.gg") -> bool:
        """카카오톡 '나에게 보내기' 기본 텍스트 템플릿 메시지 전송"""
        if not self.tokens.get("access_token"):
            raise ValueError(
                "Access Token이 없습니다. 먼저 kakao_auth_helper.py를 실행하여 카카오 로그인을 완료해주세요."
            )

        send_url = "https://kapi.kakao.com/v2/api/talk/memo/default/send"
        template_object = {
            "object_type": "text",
            "text": text,
            "link": {
                "web_url": web_url,
                "mobile_web_url": web_url,
            },
            "button_title": "OP.GG 전적 확인",
        }

        headers = {
            "Authorization": f"Bearer {self.tokens['access_token']}",
            "Content-Type": "application/x-www-form-urlencoded",
        }
        payload = {"template_object": json.dumps(template_object, ensure_ascii=False)}

        response = requests.post(send_url, headers=headers, data=payload)

        # 토큰 만료 에러(401 Unauthorized / code -401) 발생 시 자동 갱신 후 1회 재시도
        if response.status_code == 401 or (response.status_code == 400 and response.json().get("code") == -401):
            print("[KakaoClient] Access Token이 만료되어 재발급을 시도합니다...")
            new_access_token = self.refresh_access_token()
            headers["Authorization"] = f"Bearer {new_access_token}"
            response = requests.post(send_url, headers=headers, data=payload)

        if response.status_code == 200 and response.json().get("result_code") == 0:
            print("[KakaoClient] 카카오톡 메시지가 성공적으로 전송되었습니다.")
            return True
        else:
            print(f"[KakaoClient] 메시지 전송 실패: {response.status_code} - {response.text}")
            return False


if __name__ == "__main__":
    client = KakaoClient()
    test_msg = "🎮 [롤 일일 전적봇] 카카오톡 메시지 연동 테스트입니다!\n정상 작동 중입니다."
    try:
        client.send_memo(test_msg)
    except Exception as e:
        print(f"오류: {e}")
