import os
import json
import time
from datetime import datetime, timedelta
import requests
from dotenv import load_dotenv

load_dotenv()


class RiotClient:
    def __init__(self, api_key: str = None, continent: str = "asia", region: str = "kr"):
        self.api_key = api_key or os.getenv("RIOT_API_KEY")
        self.continent = continent or os.getenv("SUMMONER_CONTINENT", "asia")
        self.region = region or os.getenv("SUMMONER_REGION", "kr")
        self.headers = {"X-Riot-Token": self.api_key}

    def get_account_by_riot_id(self, game_name: str, tag_line: str) -> dict:
        """소환사명과 태그로 Account 정보(PUUID) 조회"""
        url = f"https://{self.continent}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/{game_name}/{tag_line}"
        response = requests.get(url, headers=self.headers)
        if response.status_code == 200:
            return response.json()
        elif response.status_code == 401:
            raise ValueError("Riot API Key가 유효하지 않거나 만료되었습니다.")
        elif response.status_code == 404:
            raise ValueError(f"계정을 찾을 수 없습니다: {game_name}#{tag_line}")
        else:
            response.raise_for_status()

    def get_league_entries_by_puuid(self, puuid: str) -> list:
        """PUUID로 리그(티어, LP) 정보 조회"""
        url = f"https://{self.region}.api.riotgames.com/lol/league/v4/entries/by-puuid/{puuid}"
        response = requests.get(url, headers=self.headers)
        if response.status_code == 200:
            return response.json()
        else:
            response.raise_for_status()

    def get_matches_by_puuid(self, puuid: str, start_time: int = None, count: int = 50) -> list:
        """PUUID로 매치 ID 목록 조회 (start_time: 초 단위 Unix Timestamp)"""
        url = f"https://{self.continent}.api.riotgames.com/lol/match/v5/matches/by-puuid/{puuid}/ids"
        params = {"count": count}
        if start_time:
            params["startTime"] = start_time
        response = requests.get(url, headers=self.headers, params=params)
        if response.status_code == 200:
            return response.json()
        elif response.status_code == 401:
            raise ValueError("Riot API Key가 유효하지 않거나 만료되었습니다.")
        else:
            response.raise_for_status()

    def get_match_detail(self, match_id: str) -> dict:
        """매치 상세 정보 조회"""
        url = f"https://{self.continent}.api.riotgames.com/lol/match/v5/matches/{match_id}"
        response = requests.get(url, headers=self.headers)
        if response.status_code == 200:
            return response.json()
        else:
            response.raise_for_status()

    def extract_participant_stats(self, match_data: dict, puuid: str) -> dict:
        """매치 데이터에서 특정 소환사의 전적 데이터만 추출"""
        info = match_data.get("info", {})
        queue_id = info.get("queueId", 0)
        game_duration = info.get("gameDuration", 0)  # seconds
        game_mode = info.get("gameMode", "CLASSIC")

        queue_types = {
            420: "솔로랭크",
            440: "자유랭크",
            450: "칼바람나락",
            490: "빠른대전",
            1700: "아레나",
        }
        mode_name = queue_types.get(queue_id, game_mode)

        participant = None
        for p in info.get("participants", []):
            if p.get("puuid") == puuid:
                participant = p
                break

        if not participant:
            return None

        win = participant.get("win", False)
        champion_name = participant.get("championName", "Unknown")
        kills = participant.get("kills", 0)
        deaths = participant.get("deaths", 0)
        assists = participant.get("assists", 0)
        damage = participant.get("totalDamageDealtToChampions", 0)
        cs = participant.get("totalMinionsKilled", 0) + participant.get("neutralMinionsKilled", 0)

        kda_ratio = (kills + assists) / deaths if deaths > 0 else (kills + assists)

        return {
            "match_id": match_data.get("metadata", {}).get("matchId"),
            "mode": mode_name,
            "win": win,
            "champion": champion_name,
            "kills": kills,
            "deaths": deaths,
            "assists": assists,
            "kda_ratio": round(kda_ratio, 2),
            "damage": damage,
            "cs": cs,
            "duration_min": round(game_duration / 60, 1),
        }

    def get_daily_summary(self, game_name: str, tag_line: str, hours: int = 24) -> str:
        """지난 N시간 동안의 전적 요약 메시지 생성"""
        account = self.get_account_by_riot_id(game_name, tag_line)
        puuid = account["puuid"]

        # 시작 시간 계산 (초 단위 Unix Timestamp)
        start_time = int((datetime.now() - timedelta(hours=hours)).timestamp())
        match_ids = self.get_matches_by_puuid(puuid, start_time=start_time)

        now_str = datetime.now().strftime("%Y-%m-%d %H:%M")
        start_str = (datetime.now() - timedelta(hours=hours)).strftime("%m/%d %H:%M")

        header = f"🎮 [{game_name}#{tag_line}] 롤 일일 전적 리포트\n"
        header += f"⏰ 기간: {start_str} ~ {datetime.now().strftime('%m/%d %H:%M')}\n"

        # LP 계산 및 로직
        try:
            leagues = self.get_league_entries_by_puuid(puuid)
            solo_q = next((lg for lg in leagues if lg["queueType"] == "RANKED_SOLO_5x5"), None)
            
            if solo_q:
                current_tier = f"{solo_q['tier']} {solo_q['rank']}"
                current_lp = solo_q['leaguePoints']
                lp_str = f"{current_tier} - {current_lp} LP"

                # 저장된 이전 LP 읽기
                os.makedirs("data", exist_ok=True)
                lp_file = "data/last_lp.json"
                last_lp_data = None
                
                if os.path.exists(lp_file):
                    try:
                        with open(lp_file, "r", encoding="utf-8") as f:
                            last_lp_data = json.load(f)
                    except:
                        pass
                
                # 변화량 계산
                if last_lp_data:
                    last_tier = last_lp_data.get("tier")
                    last_lp = last_lp_data.get("lp", 0)
                    
                    if current_tier == last_tier:
                        diff = current_lp - last_lp
                        if diff > 0:
                            lp_str += f" (📈 +{diff} LP)"
                        elif diff < 0:
                            lp_str += f" (📉 {diff} LP)"
                        else:
                            lp_str += " (변동 없음)"
                    else:
                        lp_str += f" (어제 {last_tier} {last_lp} LP ➡️ 오늘 {current_tier} {current_lp} LP)"
                else:
                    lp_str += " (초기 데이터 저장됨)"
                
                # 현재 상태 저장
                with open(lp_file, "w", encoding="utf-8") as f:
                    json.dump({"tier": current_tier, "lp": current_lp, "date": now_str}, f, ensure_ascii=False)
                
                header += f"🏅 솔로랭크: {lp_str}\n"
            else:
                header += "🏅 솔로랭크: 배치 진행 중 또는 기록 없음\n"
        except Exception as e:
            print(f"LP 데이터를 가져오는 중 오류 발생: {e}")

        header += "━" * 20 + "\n"

        if not match_ids:
            return header + "😴 지난 24시간 동안 플레이한 게임이 없습니다."

        stats_list = []
        for mid in match_ids:
            try:
                detail = self.get_match_detail(mid)
                stat = self.extract_participant_stats(detail, puuid)
                if stat:
                    stats_list.append(stat)
                time.sleep(0.05)  # Riot Rate Limit 방지
            except Exception as e:
                print(f"Error fetching match {mid}: {e}")

        total_games = len(stats_list)
        wins = sum(1 for s in stats_list if s["win"])
        losses = total_games - wins
        win_rate = round((wins / total_games) * 100, 1) if total_games > 0 else 0

        tot_kills = sum(s["kills"] for s in stats_list)
        tot_deaths = sum(s["deaths"] for s in stats_list)
        tot_assists = sum(s["assists"] for s in stats_list)
        avg_kda = (tot_kills + tot_assists) / tot_deaths if tot_deaths > 0 else (tot_kills + tot_assists)

        summary_body = f"📊 총 전적: {total_games}전 {wins}승 {losses}패 ({win_rate}%)\n"
        summary_body += f"⚔️ KDA: {tot_kills}/{tot_deaths}/{tot_assists} (평균 {avg_kda:.2f})\n\n"

        # 챔피언별 요약
        champ_stats = {}
        for s in stats_list:
            c = s["champion"]
            if c not in champ_stats:
                champ_stats[c] = {"games": 0, "wins": 0, "kills": 0, "deaths": 0, "assists": 0}
            champ_stats[c]["games"] += 1
            if s["win"]:
                champ_stats[c]["wins"] += 1
            champ_stats[c]["kills"] += s["kills"]
            champ_stats[c]["deaths"] += s["deaths"]
            champ_stats[c]["assists"] += s["assists"]

        summary_body += "[🏆 플레이한 챔피언]\n"
        # 게임 판수 내림차순 정렬
        sorted_champs = sorted(champ_stats.items(), key=lambda x: x[1]["games"], reverse=True)
        for champ, cs_info in sorted_champs:
            c_games = cs_info["games"]
            c_wins = cs_info["wins"]
            c_losses = c_games - c_wins
            c_kda = (cs_info["kills"] + cs_info["assists"]) / cs_info["deaths"] if cs_info["deaths"] > 0 else (cs_info["kills"] + cs_info["assists"])
            summary_body += f"• {champ}: {c_games}판 ({c_wins}승 {c_losses}패) | 평점 {c_kda:.2f}\n"

        summary_body += "\n[📜 최근 게임 기록]\n"
        for idx, s in enumerate(stats_list[:5], 1):  # 최근 최대 5판 요약
            result_str = "승리 🟢" if s["win"] else "패배 🔴"
            summary_body += f"{idx}. {s['champion']} ({s['mode']}) - {result_str}\n"
            summary_body += f"   {s['kills']}/{s['deaths']}/{s['assists']} (KDA {s['kda_ratio']}) | 딜량 {s['damage']:,}\n"

        if len(stats_list) > 5:
            summary_body += f"... 외 {len(stats_list) - 5}경기\n"

        footer = "\n" + "━" * 20 + "\n오늘도 수고하셨습니다! 👍"
        return header + summary_body + footer


if __name__ == "__main__":
    name = os.getenv("SUMMONER_NAME", "Hide on bush")
    tag = os.getenv("TAG_LINE", "KR1")
    print(f"Riot API 테스트 시작: {name}#{tag}")
    client = RiotClient()
    try:
        msg = client.get_daily_summary(name, tag, hours=48)  # 테스트용으로 48시간 범위
        print("\n[생성된 카카오톡 메시지 미리보기]:\n")
        print(msg)
    except Exception as e:
        print(f"오류 발생: {e}")
