import os
import sys
import io
import json
import urllib.parse
import webbrowser
import requests
from http.server import HTTPServer, BaseHTTPRequestHandler
from dotenv import load_dotenv

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8")
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding="utf-8")

load_dotenv()

REST_API_KEY = os.getenv("KAKAO_REST_API_KEY", "").strip()
CLIENT_SECRET = os.getenv("KAKAO_CLIENT_SECRET", "").strip()
REDIRECT_URI = os.getenv("KAKAO_REDIRECT_URI", "http://localhost:5000/oauth").strip()
TOKEN_FILE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "kakao_tokens.json")

AUTH_CODE = None


class OAuthCallbackHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        global AUTH_CODE
        parsed_url = urllib.parse.urlparse(self.path)
        if parsed_url.path == "/oauth":
            query_params = urllib.parse.parse_qs(parsed_url.query)
            if "code" in query_params:
                AUTH_CODE = query_params["code"][0]
                self.send_response(200)
                self.send_header("Content-type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(
                    """
                    <html>
                    <head><meta charset="utf-8"><title>카카오 인증 성공</title></head>
                    <body style="font-family: sans-serif; text-align: center; padding-top: 60px; background-color: #f8f9fa;">
                        <h1 style="color: #2e7d32; font-size: 32px;">🎉 카카오 인증 성공!</h1>
                        <p style="font-size: 18px; color: #555;">인가 코드가 성공적으로 전달되었습니다.</p>
                        <p style="font-size: 16px; color: #888;">이제 이 창을 닫으셔도 됩니다.</p>
                    </body>
                    </html>
                    """.encode("utf-8")
                )
            elif "error" in query_params:
                err_code = query_params.get("error", [""])[0]
                err_desc = query_params.get("error_description", ["알 수 없는 오류"])[0]
                self.send_response(400)
                self.send_header("Content-type", "text/html; charset=utf-8")
                self.end_headers()
                self.wfile.write(
                    f"""
                    <html>
                    <head><meta charset="utf-8"><title>인증 실패</title></head>
                    <body style="font-family: sans-serif; text-align: center; padding-top: 60px;">
                        <h1 style="color: #d32f2f;">인증 실패 ({err_code})</h1>
                        <p>{err_desc}</p>
                    </body>
                    </html>
                    """.encode("utf-8")
                )
        else:
            self.send_response(404)
            self.end_headers()

    def log_message(self, format, *args):
        pass


def exchange_code_for_tokens(auth_code: str, rest_api_key: str, client_secret: str, redirect_uri: str) -> dict:
    url = "https://kauth.kakao.com/oauth/token"
    headers = {"Content-Type": "application/x-www-form-urlencoded;charset=utf-8"}
    
    # 1. client_secret 포함하여 요청
    data = {
        "grant_type": "authorization_code",
        "client_id": rest_api_key,
        "redirect_uri": redirect_uri,
        "code": auth_code,
    }
    if client_secret:
        data["client_secret"] = client_secret

    print(f"[Debug] 요청 데이터: client_id={rest_api_key[:6]}..., client_secret={'설정됨' if client_secret else '없음'}, redirect_uri={redirect_uri}")
    response = requests.post(url, headers=headers, data=data)
    
    # 만약 client_secret으로 인해 실패했을 경우 client_secret 없이 1회 더 재시도
    if response.status_code != 200 and client_secret:
        print(f"[Debug] 1차 요청 실패({response.status_code}), client_secret 제외 후 재시도...")
        data_no_secret = {
            "grant_type": "authorization_code",
            "client_id": rest_api_key,
            "redirect_uri": redirect_uri,
            "code": auth_code,
        }
        response = requests.post(url, headers=headers, data=data_no_secret)

    if response.status_code == 200:
        return response.json()
    else:
        raise RuntimeError(f"토큰 발급 실패: {response.text}")


def main():
    global AUTH_CODE, REST_API_KEY, CLIENT_SECRET, REDIRECT_URI
    print("=" * 65)
    print("🔑 카카오톡 OAuth 2.0 최초 인증 도우미")
    print("=" * 65)

    params = {
        "client_id": REST_API_KEY,
        "redirect_uri": REDIRECT_URI,
        "response_type": "code",
        "scope": "talk_message",
    }
    auth_url = f"https://kauth.kakao.com/oauth/authorize?{urllib.parse.urlencode(params)}"

    print(f"\n[1] 브라우저에서 인증 창을 엽니다:\n{auth_url}\n")

    try:
        webbrowser.open(auth_url)
    except Exception:
        pass

    parsed_redirect = urllib.parse.urlparse(REDIRECT_URI)
    port = parsed_redirect.port or 5000

    print(f"[2] 로컬 인증 수신 서버(포트 {port}) 대기 중...")
    print("-" * 65)

    try:
        httpd = HTTPServer(("", port), OAuthCallbackHandler)
        httpd.timeout = 2.0
        
        while AUTH_CODE is None:
            httpd.handle_request()
            
    except OSError as e:
        print(f"\n[!] 로컬 {port} 포트 바인딩 오류: {e}")
        return

    if not AUTH_CODE:
        print("[!] 인가 코드를 가져오지 못했습니다.")
        return

    print(f"\n[3] 인가 코드 수신 완료: {AUTH_CODE[:15]}...")
    print("[4] 카카오 서버와 토큰 교환 중...")

    try:
        tokens = exchange_code_for_tokens(AUTH_CODE, REST_API_KEY, CLIENT_SECRET, REDIRECT_URI)
        with open(TOKEN_FILE_PATH, "w", encoding="utf-8") as f:
            json.dump(tokens, f, ensure_ascii=False, indent=2)

        print("\n" + "=" * 65)
        print(f"🎉 성공! 토큰이 파일로 저장되었습니다: {TOKEN_FILE_PATH}")
        print("=" * 65 + "\n")
    except Exception as e:
        print(f"\n[❌ 오류 발생] {e}")


if __name__ == "__main__":
    main()
