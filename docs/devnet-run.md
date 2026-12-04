# 시험용 USDC 공동주문 devnet 실행 기록

2026-12-03 00:16:27 KST에 기존 프로그램 ID로 처음 배포했습니다. 00:17:15~00:18:24 KST 시연 거래 15건과 배포 거래 모두 공식 devnet RPC에서 `finalized`로 확인했습니다. [프로그램](https://explorer.solana.com/address/EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc?cluster=devnet) · [최초 배포 거래](https://explorer.solana.com/tx/4PDxXF8jvH3Weczn1PSBJs2SdkqvHxSXtDXBRc9eCF8ihyhTmRbGSFHoVCHHoADhHW8dQrmzsbSDahFEBZPTa9Zd?cluster=devnet)

네트워크 `devnet` · genesis hash `EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG`

Program ID `EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc` · upgrade authority `nWokexqmrojGPrb7DS7mao7h3kMNHD5gAo5xQpbv6KR`

배포 슬롯은 528706488, ProgramData 계정은 `99DM4CSwNFnePEi5TRgc4XSeiysKRadq8HrCPGqWAH2R`입니다. `solana program dump`로 내려받은 203,192바이트와 배포에 사용한 파일의 SHA-256이 `9a6f7fed628ceecc6fd51dd2a4f9cbf7e2fb9e48ac905ee74dc100c32ffe0124`로 일치했습니다.

| 배포·시연 단계 | 권한 지갑의 devnet SOL 잔액 | 해당 단계 출금액 |
|---|---:|---:|
| 배포 전 | 2.600000000 | — |
| 배포 직후 | 2.074887825 | 0.525112175 |
| 시연 완료 | 2.063725625 | 0.011162200 |

시험용 mint `71GUtHWeR6YJGAM8Rfwv44fspEWPavehgMYi3rxu43a4` (SPL Token, 소수 6자리)

| 회차 | 계정 | 금고 |
|---|---|---|
| 성사 | `HTytu4s9DQR2mfUDm5LzAiRpseZL6PDFxbNUy12tiUHW` | `E3Qy4Z3Zh2vbhfH3Bzqb5rJjxyfFo8CaweQvbTJT4sre` |
| 미달 | `AWhuQSoaaZGNzrfNwFcoepz4axRcUVCvJRLWgEFbBLZK` | `EqK9eWsXrirh2TDkTLUfLYZhFE8vMy6yKzhX9mz5c8XR` |

| 역할 | 지갑 |
|---|---|
| seller | `7zy7FdHqW6D65qB3YZixZekQXAsFh4wPPjHzRB5QATu7` |
| fee | `9wu8kFJpW3PBbpKAikdsRnhf7fisW28AosDfDmReDbTM` |
| first | `AKmZkhwHbnkpTDLDMCAs6PWRhUT3vCwHvedwvJJQexMD` |
| bulk | `5FtHrFiyKBr27agjVNukk9xuiG7aEERjBAA2ApLmWoY8` |
| refund | `Hf7wzBoZs2cKaPethd46SD2aHmnia23kct5DD8rh5FD6` |

## 거래별 확인된 토큰 잔액

수량 단위는 시험용 USDC입니다. 대시는 해당 계정을 생성하기 전입니다. 각 행은 거래 확인 후 RPC에서 읽었습니다.

| 실행 | 서명 및 탐색기 | 판매사 | 수수료 | 첫 구매자 | 추가 구매자 | 미달 구매자 | 성사 금고 | 미달 금고 |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| 시험용 USDC 발행 계정 생성 | [39ff5QiMfNsbb7BnXoy8hCHrNBanqa7yJ64Ti3Lwxmr8tQ4zB1nQ6UiSJAaox7QEHSAUVTH9HkyZdsY25yQZdRtP](https://explorer.solana.com/tx/39ff5QiMfNsbb7BnXoy8hCHrNBanqa7yJ64Ti3Lwxmr8tQ4zB1nQ6UiSJAaox7QEHSAUVTH9HkyZdsY25yQZdRtP?cluster=devnet) | — | — | — | — | — | — | — |
| 판매사 계정 준비 | [2maiYmPk9vCcBdBUwjsD73MK3BafPsgHMVHGQehXm3MvDMsaj3i5oH6zZNqLAoiByG6wLHWWTPEKHCFLcfUEFwGg](https://explorer.solana.com/tx/2maiYmPk9vCcBdBUwjsD73MK3BafPsgHMVHGQehXm3MvDMsaj3i5oH6zZNqLAoiByG6wLHWWTPEKHCFLcfUEFwGg?cluster=devnet) | 0 | — | — | — | — | — | — |
| 수수료 계정 준비 | [48CefyL3AjcpD6AeUKGCCqZXrLeWwfbYsSnQPEhjYTnU47u9Pd6kxq2yuuRqxCpN5rhySt2iFN17svCATAPrJBDj](https://explorer.solana.com/tx/48CefyL3AjcpD6AeUKGCCqZXrLeWwfbYsSnQPEhjYTnU47u9Pd6kxq2yuuRqxCpN5rhySt2iFN17svCATAPrJBDj?cluster=devnet) | 0 | 0 | — | — | — | — | — |
| 첫 구매자 계정 준비 | [63yBn3SfouNw1HERnJoDXiXGTVpCDkLaenHh2Gj2ALJdQYMgrkQwhmpWzV1uis6qqC7gPeb6gJbBXfz8wU528CTx](https://explorer.solana.com/tx/63yBn3SfouNw1HERnJoDXiXGTVpCDkLaenHh2Gj2ALJdQYMgrkQwhmpWzV1uis6qqC7gPeb6gJbBXfz8wU528CTx?cluster=devnet) | 0 | 0 | 100 | — | — | — | — |
| 추가 구매자 계정 준비 | [8pRftmCcBLfm9oXHwacw57b6fB4BRoZBuX5Ct6nT3FMEWYuWYNCyZ5KsdY3MZfuctK5uEyx5Zeb1PGjMe42eqKx](https://explorer.solana.com/tx/8pRftmCcBLfm9oXHwacw57b6fB4BRoZBuX5Ct6nT3FMEWYuWYNCyZ5KsdY3MZfuctK5uEyx5Zeb1PGjMe42eqKx?cluster=devnet) | 0 | 0 | 100 | 1,900 | — | — | — |
| 미달 구매자 계정 준비 | [24vkYr358e5r9eMaC7QkkZhtFByA8q9Tc7L3LSTDoxD3s9Xkyk76qepgB7fSdWkBAeiPM4aYCeoSVBkkj2H867y6](https://explorer.solana.com/tx/24vkYr358e5r9eMaC7QkkZhtFByA8q9Tc7L3LSTDoxD3s9Xkyk76qepgB7fSdWkBAeiPM4aYCeoSVBkkj2H867y6?cluster=devnet) | 0 | 0 | 100 | 1,900 | 900 | — | — |
| 두 회차 개설 | [X3Am4m4CWmtERY5VrwbS9uGG9ZHMAX6563q3gpL84iAQqHXL5squGXfnGxL2sUjU5NrQnY1SHMoeMqa8SVM9HY3](https://explorer.solana.com/tx/X3Am4m4CWmtERY5VrwbS9uGG9ZHMAX6563q3gpL84iAQqHXL5squGXfnGxL2sUjU5NrQnY1SHMoeMqa8SVM9HY3?cluster=devnet) | 0 | 0 | 100 | 1,900 | 900 | 0 | 0 |
| 첫 구매자 1대 예치 | [2PeEwBq4doTUMRkVo2pJEP2d8GQQ3SPpbFt5hQHbVtCCKnzj4XpywdQ5tV6BsjSw3iecwMw4DvYfWLHkeJzHefRM](https://explorer.solana.com/tx/2PeEwBq4doTUMRkVo2pJEP2d8GQQ3SPpbFt5hQHbVtCCKnzj4XpywdQ5tV6BsjSw3iecwMw4DvYfWLHkeJzHefRM?cluster=devnet) | 0 | 0 | 0 | 1,900 | 900 | 100 | 0 |
| 추가 18대 예치 | [4pW9q8R2KfsPQVXu4PApGuRRmRjgqJtWheEC3VVv6kEDKeyd79jsuAhNS1LwbBTfPV6xyTSMat4Lv6KSHiK12RTW](https://explorer.solana.com/tx/4pW9q8R2KfsPQVXu4PApGuRRmRjgqJtWheEC3VVv6kEDKeyd79jsuAhNS1LwbBTfPV6xyTSMat4Lv6KSHiK12RTW?cluster=devnet) | 0 | 0 | 0 | 100 | 900 | 1,900 | 0 |
| 미달 9대 예치 | [4TUoKbpxKxqiLZ9cGvMQn9EHmmcKhXtGDe1cAXnd2LtCcBvv27TJPzzdoEEiZ8LbM33Bb1Tp6fzbcWVt6EjRGFFA](https://explorer.solana.com/tx/4TUoKbpxKxqiLZ9cGvMQn9EHmmcKhXtGDe1cAXnd2LtCcBvv27TJPzzdoEEiZ8LbM33Bb1Tp6fzbcWVt6EjRGFFA?cluster=devnet) | 0 | 0 | 0 | 100 | 0 | 1,900 | 900 |
| 20번째 예치 | [3fKJqF1B8nQvFq2cm8YZoMeckWMxwcXUrM525hbiXXFktvvoZXXqygC3GsCULnq7J8pjTP6s3iZvp5tpJGyS721e](https://explorer.solana.com/tx/3fKJqF1B8nQvFq2cm8YZoMeckWMxwcXUrM525hbiXXFktvvoZXXqygC3GsCULnq7J8pjTP6s3iZvp5tpJGyS721e?cluster=devnet) | 0 | 0 | 0 | 0 | 0 | 2,000 | 900 |
| 성사 회차 정산 | [3i3vwT2UsNzGyjReMvpDo185xDfVCY1qRTxMmDHHEmeEQWPGec7wSTztKpYKQMP91iCqprMX3ztsxUf44Fp6YHhu](https://explorer.solana.com/tx/3i3vwT2UsNzGyjReMvpDo185xDfVCY1qRTxMmDHHEmeEQWPGec7wSTztKpYKQMP91iCqprMX3ztsxUf44Fp6YHhu?cluster=devnet) | 1,584 | 16 | 0 | 0 | 0 | 400 | 900 |
| 첫 구매자 차액 청구 | [3V9G5wdbLMWE536M9mKWtebsyQ2a3NLnrKprGi5St4sS7p4siRBydsooCJ7c1FZoRD46FNdqFGfpwUhozS4TouZ6](https://explorer.solana.com/tx/3V9G5wdbLMWE536M9mKWtebsyQ2a3NLnrKprGi5St4sS7p4siRBydsooCJ7c1FZoRD46FNdqFGfpwUhozS4TouZ6?cluster=devnet) | 1,584 | 16 | 20 | 0 | 0 | 380 | 900 |
| 추가 구매자 차액 청구 | [2TuDbr1rWuabNrMwGwwqnRfXmuv2tj3JjXo6K8ZV7F7f57ctEixNduMNuNE54ucM5qT593igsQS3UgsJaxzFSMt1](https://explorer.solana.com/tx/2TuDbr1rWuabNrMwGwwqnRfXmuv2tj3JjXo6K8ZV7F7f57ctEixNduMNuNE54ucM5qT593igsQS3UgsJaxzFSMt1?cluster=devnet) | 1,584 | 16 | 20 | 380 | 0 | 0 | 900 |
| 미달 전액 반환 | [2FXDZEaxobshi8UYe89cEwK4QS5GKCzbRdWoQQ2ave2MmWB1XRwGMXnvpcKfXfcwuoGwPBt8s1oYDK8LHmaRyqZp](https://explorer.solana.com/tx/2FXDZEaxobshi8UYe89cEwK4QS5GKCzbRdWoQQ2ave2MmWB1XRwGMXnvpcKfXfcwuoGwPBt8s1oYDK8LHmaRyqZp?cluster=devnet) | 1,584 | 16 | 20 | 380 | 900 | 0 | 0 |

20대의 예치 합계 2,000에서 판매사 1,584, 수수료 16, 구매자 차액 400을 지급했습니다. 9대의 예치 합계 900은 미달 구매자가 단독 서명한 반환 거래로 회수했습니다. 두 금고의 마지막 잔액은 0입니다.

## 거래와 화면 대조

공식 RPC의 `getTransaction`으로 시연 15건에서 해당 mint의 거래 전후 토큰 잔액을 위 표와 대조했습니다. 정산 한 건에서 성사 금고가 1,600 USDC 줄고 판매사와 수수료 수취처가 각각 1,584와 16 USDC를 받았습니다. 첫 구매자와 추가 구매자는 각자 서명해 20과 380 USDC를 청구했습니다. 반환 거래 서명자는 위 표의 미달 구매자 한 명이었고, 금고가 900→0, 구매자가 0→900 USDC로 바뀌었습니다.

`DEMO_CLUSTER=devnet npm run dev` 화면에서 마감 전에는 첫 구매자 예상 차액 20 USDC를 확인했습니다. 마감 뒤에는 성사 회차가 ‘정산 완료’, 미달 회차가 ‘반환 완료’로 표시됐습니다. 시험 지갑 파일이 없는 디렉터리에서 다시 연 화면도 공개 회차 주소로 같은 장부와 devnet 거래 링크 15개를 표시했습니다.

배포 전 `solana program show` 결과는 아래와 같았으며, 같은 ID의 `getAccountInfo` 값도 `null`이었습니다.

```text
Error: Unable to find the account EqJRw5mguNpCxjFeMr82nWVXfTUkKmR9Usu7UgHzAsPc
```

최초 버퍼 업로드 중 공식 RPC가 다음 응답을 반환했습니다. 요청 간격을 늘려 같은 버퍼에서 재개했습니다.

```text
{"jsonrpc":"2.0","error":{"code": 429,"message":"Too many requests from your IP"}, "id": 1 }
```
