# 나는 백룸에 빠졌다, 샷건과 함께

샷건 하나로 백룸을 탈출하는 도트풍 3D 슈팅 게임입니다. 설치와 로그인 없이 브라우저에서 바로 할 수 있고, 방 코드로 최대 6명이 함께할 수 있습니다.

**플레이:** https://zarathustra18441015-bot.github.io/backroom-shotgun/

## 함께하기

1. 첫 화면에서 **함께하기**를 누르고 닉네임과 색을 정합니다.
2. 한 명이 **방 만들기**를 누르고, 나온 다섯 글자 코드나 초대 링크를 친구에게 보냅니다.
3. 친구가 코드를 넣고 들어오면 방장이 시작 레벨을 골라 시작합니다.

방을 만든 사람이 다른 앱이나 탭으로 가 있는 동안에는 새 사람이 들어올 수 없습니다. 게임 화면으로 돌아오면 기다리던 사람이 자동으로 이어집니다.

같은 방 사람들의 기기는 서로 직접 연결됩니다. 이때 서로의 IP 주소가 상대 기기에 전해지므로 아는 사람과만 하세요. 처음 서로를 찾을 때는 [PeerJS](https://peerjs.com)의 무료 공개 서버를 씁니다. 그 서버가 멈추면 방을 만들거나 들어갈 수 없습니다.

## 조작

| 키 | 동작 |
| --- | --- |
| W, S | 전진, 후진 |
| A, D, 마우스 | 회전 |
| Q, E | 옆걸음 |
| P, 클릭 | 공격 |
| Space, Shift | 점프, 앉기 |
| M, Esc | 지도, 메뉴 |
| 1~6 | 그 번호의 팀원에게 구출 신호 (앞선 맵에서) |
| H | 구출 신호에 동의 |
| V, B | 마이크, 헤드폰 켜고 끄기 |

휴대폰에서는 왼쪽 스틱과 화면의 버튼으로 합니다.

## 파일

| 파일 | 내용 |
| --- | --- |
| `index.html` | 화면과 메뉴 |
| `game.js` | 엔진, 레벨 1과 2 |
| `house.js`, `woods.js`, `mart.js`, `cellar.js` | 레벨 3, 4, 5, 6 |
| `fire.js` | 화염방사기 |
| `net.js` | 함께하기: 사람, 적, 맵의 동기화와 구출 |
| `link.js` | 기기끼리 직접 잇는 통신 |
| `talk.js` | 음성채팅 |
| `sprites.js`, `suit.js`, `voices.js` | 그림과 목소리 데이터 |

빌드 과정이 없습니다. 내 컴퓨터에서 열어 보려면 이 폴더에서 `python3 -m http.server`를 실행하고 `http://localhost:8000`을 엽니다.

## 출처

- 레벨 5 "안전한 마트"는 SCP 재단의 [SCP-3008](https://scp-wiki.wikidot.com/scp-3008)(Mortos 작, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/deed.ko))에서 모티브를 얻었습니다.
- 글꼴: [Galmuri](https://github.com/quiple/galmuri) (SIL Open Font License 1.1)
- 통신: [PeerJS](https://github.com/peers/peerjs) 1.5.5 (MIT, `lib/peerjs-LICENSE.txt`)
