# Матрица исходников

| PR | Точный HEAD | Отношение к #849 | Решение |
|---|---|---|---|
| [#829](https://github.com/margaryanlabs/decision-command/pull/829) | `e5372f80a635908ef2f2b5c4199c9849ac77d825` | Предок | Сохранить Exchange Command. Согласовать старый schema baseline с новыми вызовами. |
| [#830](https://github.com/margaryanlabs/decision-command/pull/830) | `ed68f356a95ce0eaf7b8fa6b5f02baf594a539de` | Diverged, 2 уникальных коммита | Перенесён раздел журнала HELIX о QA v12–v14. Тест v22 в #849 уже охватывает разбивку строки и ограничивает область совпадения, проверка сохранена. |
| [#840](https://github.com/margaryanlabs/decision-command/pull/840) | `0bfee9e88b8fae904a48a762ad416f85a493b77a` | Предок | В составе интеграционной истории. |
| [#844](https://github.com/margaryanlabs/decision-command/pull/844) | `0d4d6cf2172fd9f9d2428879293c7162ca5eaaf4` | Предок | Сохранены Lens и мобильные проверки. |
| [#846](https://github.com/margaryanlabs/decision-command/pull/846) | `e41053aa983334c488f2234f1eb31acdd63cfd7f` | Предок | Сохранены раздельный HELIX entitlement и ограничения активации. |
| [#847](https://github.com/margaryanlabs/decision-command/pull/847) | `62f4aa6b25fde12060f70f0a7db777ee29f71e62` | Предок, 4 коммита до #849 | Это текущий SHA Render preview. |
| [#848](https://github.com/margaryanlabs/decision-command/pull/848) | `4833ff2eae8321183bbc12ac6d048e9b50ebca11` | Diverged, 23 уникальных коммита | Принят ранее согласованный перенос витрины в #849. Новое массовое слияние восстановило бы повторные реализации. |
| [#849](https://github.com/margaryanlabs/decision-command/pull/849) | `cf2342377dbb6693d040e1efb27c543bbf386444` | База | От неё создана отдельная ветка. Сверены blob SHA исходных файлов, изменённых в backend. |

Список открытых PR GitHub не показал веток новее #849, затрагивающих эту миссию. Локальная QA-сборка использует восстановленный снимок и проверенные GitHub blobs. Интеграционный GitHub-коммит собран поверх точного дерева #849.
