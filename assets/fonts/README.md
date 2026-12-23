# 말씀카드 폰트 (앱 내장)

말씀카드가 인터넷 없이, 안드로이드 WebView에서도 같은 모양으로 그려지도록 폰트를 앱에 넣었습니다.
2026-12-02 최종: **동해독도체(먹물 붓글씨) + 나눔손글씨 붓**.
2026-12-22: 아래 본문·출처·하단 글씨를 **연성체(Yeon Sung)**로 교체(대표님 확정 2안). 2026-12-23 `smd-v2.7.44`: 아래 본문·출처·하단 글씨를 **개구체(Gaegu Regular)**로 교체(대표님 확정). 제목·위 큰 붓글씨는 그대로.

| 파일 | 폰트 | 쓰는 곳 | 라이선스 |
|---|---|---|---|
| `EastSeaDokdo.woff2` | 동해독도체 (East Sea Dokdo) | 말씀카드의 큰 핵심 어구 | SIL Open Font License 1.1 (Google Fonts) |
| `NanumBrushScript.woff2` | 나눔손글씨 붓 | 카드 제목(`오늘의 말씀`)·큰 어구 보조 | SIL Open Font License 1.1 (Google Fonts) |
| `Gaegu-Regular.ttf` | 개구체 (Gaegu Regular) | 카드 아래 본문·출처·하단 브랜드 줄 (2026-12-23~) | SIL Open Font License 1.1 (Google Fonts · `Gaegu-OFL.txt`) |
| `YeonSung.ttf` | 연성체 (Yeon Sung) | (2026-12-22~23 쓰던 아래 글씨 — 지금은 쓰지 않음) | SIL Open Font License 1.1 (Google Fonts · `YeonSung-OFL.txt`) |
| `Jua.woff2` | 주아 (Jua) | 낙관 예비 글자(도장 이미지를 못 불러올 때만) | SIL Open Font License 1.1 |

- 개구체: Copyright 2018 The Gaegu Project Authors · SIL OFL 1.1 · 원문 `assets/fonts/Gaegu-OFL.txt`. 소스는 Google Fonts `ofl/gaegu` (`Gaegu-Regular.ttf`, 400 · 2026-12-23 내려받음). CSS `@font-face` 이름은 `Gaegu`, 캔버스 렌더 전 `document.fonts.load('400 32px "Gaegu"')`로 로드를 확인한다.
- 연성체: Copyright 2018 The BM YEONSUNG Project Authors · SIL OFL 1.1 · 원문 `assets/fonts/YeonSung-OFL.txt`. 소스는 Google Fonts `ofl/yeonsung` (2026-12-22 내려받음).
- 2026-12-23: `assets/fonts/notoserifkr/` — **Noto Serif KR**(성경 구절·오늘의 말씀 명조체) 가변 굵기 200~900 동적 서브셋 124개(`NotoSerifKR.subset.0~123.woff2`) + `notoserifkr-dynamic-subset.css` · SIL OFL 1.1(`notoserifkr/OFL.txt`) · Google Fonts `ofl/notoserifkr` v32에서 내려받음. 앱이 웹폰트로 직접 불러와 기기·브라우저와 무관하게 같은 명조체로 보입니다(v2.7.40).
- 붉은 직인은 전상숙 님이 주신 실제 인주 도장 사진(`assets/images/card/seal-bitdeun.png`, 원본 `attachments/2026-12-01/60261-*.jpg`)을 배경만 투명하게 바꿔 그대로 찍습니다.
- 배경 종이는 실제 코튼 수채화지 질감(`assets/images/card/paper.jpg`)을 테마 색으로 옅게 물들여 씁니다.
- 뺀 폰트: 나눔손글씨 펜(글자 폭 오류), 가평한석봉·학교안심 붓펜(너무 각지고 무거움), 김정철 손글씨(붓이 아닌 펜글씨).
