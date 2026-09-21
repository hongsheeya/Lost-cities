# 계획형 Lost Cities AI

시작 비용 −20, 투자 배수, 8장 보너스를 반영하여 실행할 카드 조합을 탐험별로 계산합니다. 모든 탐험이 남은 턴 예산을 공유하며, 종료 전에 놓을 수 없는 카드는 계획 점수에서 제외합니다. 미래 카드의 기대값과 위험, 상대에게 유용한 카드를 버리는 비용도 평가합니다.

Normal은 이 계획에 따라 행동합니다. Hard는 상위 최대 3개 행동에 대해 6개의 가상 숨은 상태를 샘플링하고 3턴을 진행해 상대 대응과 점수 차이를 비교합니다. 매 행동 뒤 새 정보로 계획을 갱신합니다. 실제 상대 손패나 덱 순서는 입력으로 받지 않습니다. Web Worker에서 계산하며 행동 간 최소 650ms를 둡니다.

이는 동적 계획법과 확률적 시나리오 탐색입니다. 신경망 강화학습, 완전한 MCTS 또는 필승을 주장하지 않습니다.

## 참고 자료

- [Board Game Arena 전략](https://en.doc.boardgamearena.com/Tips_lostcities): 투자, 8장 보너스와 상대에게 유용한 카드 보류.
- [탐험 시작 전략 토론](https://boardgames.stackexchange.com/questions/2823/what-are-good-strategies-for-deciding-which-expeditions-to-start-in-lost-cities): 손패와 점수 가능성에 따른 탐험 선택.
- [Dynamic Resource Allocation for Ensemble Determinization MCTS](https://arxiv.org/abs/2607.13007): 숨은 상태 샘플링과 평가/탐색 조합 참고. 논문의 전체 알고리즘을 구현한 것은 아닙니다.

## 가중치 학습과 재현

1. `node tests/build-ai.mjs`
2. `node tests/train-ai.cjs train`
3. `node tests/train-ai.cjs validate`
4. 다시 `node tests/build-ai.mjs` 후 `node tests/evaluate-hard.cjs baseline 50`

16개 후보마다 이전 Hard와 32라운드, 초기 계획형 정책과 자기대전 16라운드, 총 768라운드로 가중치를 평가합니다. 별도 시드로 이전 Hard와 200라운드, 초기 계획형 정책과 100라운드 검증합니다. 선후공을 교대하며 무승부는 0.5승입니다. Hard는 별도 시드로 100라운드를 검증합니다.

보고서는 reports/ai-training.json, reports/ai-validation.json, reports/ai-hard-baseline.json에 저장됩니다. 상대는 이전 AI이며 사람과의 승률이 아닙니다. 표본과 상대 정책, 카드 운에 따라 결과가 달라집니다.

## 화면 검증

1440×900, 1366×768, 390×844, 375×667에서 게임과 행동 버튼이 화면 안에 들어갑니다. 긴 탐험 더미만 내부 스크롤하고 새 카드가 놓이면 끝으로 이동합니다. 높이가 500px 미만이면 접근성을 위해 페이지 스크롤을 허용합니다.
