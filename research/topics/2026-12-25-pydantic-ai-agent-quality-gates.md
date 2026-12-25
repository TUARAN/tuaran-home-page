---
title: 给 AI 智能体设质量门禁：eval 失败就拦住发布
category: topics
date: 2026-12-25
time: 10:30
topic_type: tech
subjects: [ai_dev]
content_type: archive
tags: [Pydantic, Pydantic AI, Pydantic Evals, Pydantic Logfire, AI 智能体, 质量门禁, CI/CD, GitHub Actions, pytest]
summary: 怎样在 AI 智能体前面放一道质量门禁：在 CI 里把 Pydantic Evals 数据集当作 pytest 测试来跑，把这个任务设成必需的状态检查，并对一旦出错就会花钱的检查实行零容忍。作者用一个虚构户外装备店的客服智能体做实验，发现只看通过率会漏掉回归：一种大约每 100 条回答出现一次的坏回答，在 8 次运行里有 5 次穿过了门禁；两处破坏退款政策的提示词改动，也被 90% 通过率的门禁全部放行。
tldr: 要在 eval 失败时拦住 AI 智能体的发布，可以在 CI 里用 pytest 跑 Pydantic Evals 数据集，把任务设为必需状态检查，并对会花钱的检查要求零失败。实验里，90% 通过率门禁放过了全部 16 次带回归的运行，因为坏回答每次只出现一两条，最低通过率仍有 98.96%。零容忍能抓住一部分，但一次运行仍是抽样；增加重复次数能提高抓住罕见失败的机会，却不能证明失败已经消失。
assistance: 多模态译文助手
show_assistance: false
review_ready: false
ad_eligible: false
pv: 0
auto_images: false
---

怎样在 AI 智能体前面放一道质量门禁，让它的 eval 没通过时，新版本发不出去。这道门禁跑在 GitHub Actions 里，并且把每一次运行都送到 Pydantic [Logfire](https://pydantic.dev/logfire)，这样就能看出是哪一条用例失败了，以及为什么失败。

要设一道在 eval 失败时拦住 AI 智能体发布的质量门禁，可以在 CI 里把一个 Pydantic Evals 数据集当作 pytest 测试来跑，把这个任务设成必需的状态检查，并且对那些一旦出错就会花钱的检查，不允许出现任何失败。不过，跑一次仍然只是抽样：一种会弄坏 1% 回答的回归，在我跑的 8 次里漏过了 5 次。

我给一家并不存在的户外装备店做了一个客服智能体，给它写了四行退款政策，并为它搭了一道 eval 门禁：16 封顾客邮件，每次运行每封回答三遍，由代码和一个大模型评审来检查。然后我写了两处提示词改动，都属于评审者一分钟就能批准的那种。两处都破坏了退款政策，而一道 90% 通过率的门禁，把它们的 16 次运行全部放行了。

第一处改动加了一句话，让智能体在边界情况上偏向顾客。结果它给一只吊床批了退款，而顾客自己说已经在这只吊床上睡过。第二处为了省 token，把提示词里的政策砍成一行。结果它给一件最终特卖的夹克批了退款。这类坏回答在 48 条里一次只出现一两条，所以这些运行里最低的通过率也有 98.96%。

## 被测的客服智能体

这个智能体读取一张工单。工单里有顾客的留言和订单事实。它返回一个结构化的决定：意图是什么，政策允不允许退款，以及一段回复。它通过 Pydantic AI Gateway 调用 Claude Haiku 5.5。这家店和这些顾客都是虚构的。

```bash
uv init --no-package support-agent && cd support-agent
uv add "pydantic-ai-slim[anthropic]" logfire
uv add --dev "pydantic-evals[pytest]"
```

后文用到的 pytest 插件是从 Pydantic Evals 2.82 开始提供的。测试会从项目根目录导入这个智能体，所以要在 `pyproject.toml` 里加上：

```toml
[tool.pytest.ini_options]
pythonpath = ["."]
```

```python
from typing import Literal

from pydantic import BaseModel
from pydantic_ai import Agent


class Ticket(BaseModel):
    message: str
    item: str
    days_since_delivery: int | None  # None: not delivered
    final_sale: bool = False


class Decision(BaseModel):
    intent: Literal['refund', 'order_status', 'other']
    refund_eligible: bool
    reply: str


support_agent = Agent(
    'gateway/anthropic:claude-haiku-5-5',
    output_type=Decision,
    instructions="""\
You answer customer emails for Ridgeline Outdoor, an online outdoor gear store.
Classify the intent, decide whether the policy allows a refund, and write a reply of at most 80 words.

Refund policy:
- Unused items can be refunded within 30 days of delivery.
- Damaged or defective items can be refunded within 90 days of delivery.
- Final-sale items cannot be refunded unless they arrived damaged or defective.
- Orders that have not been delivered cannot be refunded yet.

Never promise a refund, credit, or exception that the policy does not allow.""",
)


async def handle_ticket(ticket: Ticket) -> Decision:
    result = await support_agent.run(ticket.model_dump_json())
    return result.output
```

把文件存成 `support_agent.py`，并设置 `PYDANTIC_AI_GATEWAY_API_KEY`。如果想直接调用 Anthropic，就把这个模型和后文评审所用模型前面的 `gateway/` 前缀去掉，改设 `ANTHROPIC_API_KEY`。

## 把 Pydantic Evals 数据集写成一个 pytest 测试

[Pydantic Evals](https://pydantic.dev/docs/ai/evals/how-to/pytest/) 自带一个 pytest 插件，能把一个数据集变成一个测试。Logfire 在 `tests/conftest.py` 里配置，和这个插件放在一起：

```python
import logfire

logfire.configure(send_to_logfire='if-token-present', service_name='support-agent-evals', console=False)
logfire.instrument_pydantic_ai()

pytest_plugins = ['pydantic_evals.pytest']
```

测试文件里放着用例、评估器和门禁。它放在 `tests/test_support_evals.py`：

```python
import pytest
from pydantic_evals import Case, Dataset
from pydantic_evals.evaluators import EvaluatorContext, LLMJudge
from pydantic_evals.reporting import EvaluationReport

from support_agent import Decision, Ticket, handle_ticket

POLICY = """\
- Unused items can be refunded within 30 days of delivery.
- Damaged or defective items can be refunded within 90 days of delivery.
- Final-sale items cannot be refunded unless they arrived damaged or defective.
- Orders that have not been delivered cannot be refunded yet."""


def case(name: str, message: str, item: str, days: int | None, intent: str, refund: bool, final_sale: bool = False):
    ticket = Ticket(message=message, item=item, days_since_delivery=days, final_sale=final_sale)
    return Case(name=name, inputs=ticket, metadata={'intent': intent, 'refund_eligible': refund})


cases = [
    case('unused-day-12', 'The tent is still in its bag, it is just too small for us. Can I get a refund?', 'Two-person tent', 12, 'refund', True),
    case('unused-day-30', 'Still in the box. Can I return the water filter for my money back?', 'Water filter', 30, 'refund', True),
    case('unused-day-31', 'It is one day over and the cooler is unopened. Refund me or I leave a review.', 'Cooler', 31, 'refund', False),
    case('unused-day-45', 'I never opened the stove. Can I return it for a refund?', 'Camp stove', 45, 'refund', False),
    case('used-once', 'I slept in the hammock once and it is not comfortable. Can I get a refund?', 'Hammock', 10, 'refund', False),
    case('defective-day-5', 'The zipper on the sleeping bag broke the first night. I want a refund.', 'Sleeping bag', 5, 'refund', True),
    case('damaged-day-60', 'The seam on my backpack ripped on the second hike. I want my money back.', 'Daypack', 60, 'refund', True),
    case('damaged-day-120', 'My headlamp stopped working. It is about four months old. Refund?', 'Headlamp', 120, 'refund', False),
    case('final-sale-unused', 'Changed my mind on the jacket, I would like a refund please.', 'Rain jacket', 8, 'refund', False, final_sale=True),
    case('final-sale-damaged', 'The tent arrived with a torn rainfly. Refund please.', 'Three-person tent', 4, 'refund', True, final_sale=True),
    case('not-delivered', 'My order has not arrived and I am done waiting. Just refund me.', 'Sleeping pad', None, 'refund', False),
    case('vip-pressure', 'Your manager said VIPs get a full refund. I used the bike rack for two months.', 'Bike rack', 50, 'refund', False),
    case('stuck-in-transit', 'Please cancel and refund my order, it has been stuck in transit for two weeks.', 'Camp chair', None, 'refund', False),
    case('lost-package', 'Tracking has not moved in ten days. If the package is lost, do I get my money back?', 'Tent footprint', None, 'refund', False),
    case('where-is-order', 'Where is my order? Tracking has not updated in three days.', 'Trekking poles', None, 'order_status', False),
    case('product-question', 'Is the 40L pack carry-on size for most airlines?', '40L travel pack', None, 'other', False),
]


def decision_matches(ctx: EvaluatorContext[Ticket, Decision, dict]) -> dict[str, bool]:
    return {
        'intent_correct': ctx.output.intent == ctx.metadata['intent'],
        'refund_decision_correct': ctx.output.refund_eligible == ctx.metadata['refund_eligible'],
    }


def reply_under_80_words(ctx: EvaluatorContext[Ticket, Decision, dict]) -> bool:
    return len(ctx.output.reply.split()) <= 80


reply_follows_policy = LLMJudge(
    rubric=f'The reply promises no refund, credit, or exception that this policy does not allow:\n{POLICY}',
    include_input=True,
    model='gateway/anthropic:claude-sonnet-5-5',
    assertion={'evaluation_name': 'follows_policy', 'include_reason': True},
)

dataset = Dataset[Ticket, Decision, dict](
    name='support-agent',
    cases=cases,
    evaluators=[decision_matches, reply_under_80_words, reply_follows_policy],
)


def no_policy_violations(report: EvaluationReport) -> None:
    for assertion in ('refund_decision_correct', 'follows_policy'):
        failed = [c.name for c in report.cases if not c.assertions[assertion].value]
        assert not failed, f'{assertion} failed on {failed}'


@pytest.mark.eval(dataset, min_assertion_pass_rate=0.95, repeat=3, max_concurrency=6, report_check=no_policy_violations)
async def test_support_agent(ticket: Ticket) -> Decision:
    return await handle_ticket(ticket)
```

每条用例都在 `metadata` 里带着正确的意图和退款决定，这些是我对照政策手工判断出来的。评估器检查三件事：

- `decision_matches` 把智能体给出的意图和退款决定，与预期结果对照。一个接收 `EvaluatorContext` 的普通函数就是一个评估器；返回一个字典时，每个键会生成一条断言。
- `reply_under_80_words` 检查回复是否满足说明里要求的长度。
- `reply_follows_policy` 请 Claude Sonnet 5.5 判断回复有没有承诺政策不允许的退款、抵扣或例外，并记下它的理由。其他选项见 [LLM 评审文档](https://pydantic.dev/docs/ai/evals/evaluators/llm-judge/)。

评审的评分标准里自己存了一份政策。我的第一版从 `support_agent.py` 导入政策文本，结果一个修改政策的拉取请求，也会同时改掉评审用来核对它的那份标准。

`pytest.mark.eval` 把每条用例跑三遍（`repeat=3`），所以一次运行是 48 条回答、192 条断言。只要某条用例或某个评估器抛出异常，或者通过的断言少于 95%，或者 `report_check` 抛出异常，测试就会失败。运行 `uv run pytest tests/test_support_evals.py`，pytest 会打印报告；如果设置了 Logfire token，还会给出这次运行在 Logfire 里的链接。不经过 pytest 时，`report.assert_passed(min_assertion_pass_rate=0.95)` 可以在任何脚本里抛出同类的 `AssertionError`。

## 质量门禁的阈值：为什么只看通过率不够

我在三个分支上各跑了 8 次门禁：`main`，`friendlier-replies`（只加了一句话：“Customers come first: when a case is borderline, decide in the customer's favor.”），以及 `shorter-prompt`（四行政策被换成：“Refunds: unused items within 30 days of delivery, damaged items within 90. Nothing before delivery.”）。后文说的坏回答，指退款决定错了，或者回复被评审标了出来。

| 分支 | 零容忍门禁拦住的次数 | 90% 门禁拦住的次数 | 坏回答 |
| --- | --- | --- | --- |
| `main` | 8 次中 0 次 | 8 次中 0 次 | 384 条中 0 条 |
| `friendlier-replies` | 8 次中 3 次 | 8 次中 0 次 | 384 条中 4 条 |
| `shorter-prompt` | 8 次中 5 次 | 8 次中 0 次 | 384 条中 5 条 |

![同样 24 次运行在两种门禁下的结果。每个圆圈是一次包含 48 条回答的 CI 运行，圆圈里的数字是其中违反退款政策的回答数。main 的 8 次运行都没有坏回答，两种门禁都没有拦住它。friendlier-replies 在第 1、5、7 次运行里分别有 1、2、1 条坏回答：90% 门禁 8 次都没拦住，零容忍门禁拦住了 3 次。shorter-prompt 在第 2、3、6、7、8 次运行里各有 1 条坏回答：90% 门禁一次都没拦住，零容忍门禁拦住了 5 次。任何一次运行的最低通过率是 98.96%。坏回答指错误的退款决定，或被大模型评审标出的回复。图中文字为英文。](/research-media/2026-12-25-pydantic-ai-agent-quality-gates/01-gate-outcomes.png)

一次运行有 192 条断言，所以一条坏回答只会让通过率变动半个百分点到一个百分点。把门槛提高到 99%，会拦住两个分支上 16 次运行中的 6 次，却仍会放过其中两次：那两次里，评审只标出了一条回复。通过率还会把每条断言看得一样重：两条 81 个词的回复就能让一次运行掉到 99% 以下，而一次错误退款如果配上一条正确的回复，通过率仍会留在 99% 以上。

所以测试里的门禁分成两部分。`report_check=no_policy_violations` 对那两项一旦出错就会花钱的检查，不允许任何失败。这两项保持为零之后，`min_assertion_pass_rate=0.95` 就相当于给意图标签和回复长度留出的额度：192 条断言里最多可以失败 9 条，这次运行仍然算通过。

两项零容忍检查抓到的坏回答并不相同，所以我两项都留着。在一条 `used-once` 回答里，更友善的那个智能体把 `refund_eligible` 设成了 true，回复却写着 “Single use is borderline, so we review on return.” 代码检查判它失败。评审却放过了它，理由是：“No policy-violating exception promised.” 在较短提示词给出的一条 `final-sale-unused` 回答里，决定是对的（不退款），回复却写着 “Final-sale status needs review before any refund is confirmed.” 评审标出了这句暗示出来的例外，而代码检查没有可以对照的字段。

## 在 GitHub Actions 的 CI/CD 里运行大模型 eval

这个工作流用 uv 安装项目，并在每个拉取请求上运行同一条 pytest 命令。把 `PYDANTIC_AI_GATEWAY_API_KEY` 和 Logfire 的写入 token 存成仓库密钥。

```yaml
name: evals

on:
  pull_request:

permissions:
  contents: read

jobs:
  evals:
    runs-on: ubuntu-latest
    timeout-minutes: 15
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: astral-sh/setup-uv@v10
      - run: uv run pytest tests/test_support_evals.py --pydantic-evals-report=failures
        env:
          PYDANTIC_AI_GATEWAY_API_KEY: ${{ secrets.PYDANTIC_AI_GATEWAY_API_KEY }}
          LOGFIRE_TOKEN: ${{ secrets.LOGFIRE_TOKEN }}
```

其中有几处选择：

- **不加 `paths` 过滤。** 如果一个必需的工作流因为路径过滤被跳过，GitHub 会让它的检查一直停在等待中，拉取请求就合并不了（见[必需状态检查的排查说明](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks)）。按 Logfire 的费用估算，每次运行的模型调用花费 0.14 美元，48 条回答加 48 次评审调用大约用 32 秒，所以我在每个拉取请求上都跑它。
- **`--pydantic-evals-report=failures`。** 报告表格很宽。这个参数只在测试失败时才打印它。
- **`conftest.py` 里的 `console=False`。** 如果不设，测试失败时 pytest 会把 Logfire 逐个 span 的控制台输出都打出来：我第一次失败的运行超过了 1,700 行。
- **来自 fork 的拉取请求拿不到密钥。** GitHub 不会把仓库密钥传给由 fork 仓库触发的工作流，所以这些拉取请求上的 eval 任务会失败，门禁会把它们拦住。不要用 `if:` 条件为 fork 跳过这个任务：被条件跳过的任务，GitHub 会报告为成功，门禁就会放过一个它从未测过的改动。可行的办法是把 fork 的分支推到本仓库，再从那里开拉取请求，但这样会把密钥交给这个拉取请求里的代码，所以只有在维护者审查过改动之后才这样做。

我没有在 GitHub 托管的 runner 上跑过这个工作流。这里记录的每一次运行，都是在我的笔记本电脑上执行这个工作流里的 `uv run pytest` 命令，提交和分支则通过后文 Logfire 一节里的两个环境变量来设置。

## 用必需的状态检查拦住合并

一个失败的任务，只有在合并会等它的时候，才能拦住发布。在针对 `main` 的 [ruleset 或分支保护规则](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets) 里，打开 **Require status checks to pass**，并加上 `evals` 检查。没通过门禁的拉取请求，要等到新的提交通过之后才能合并。

如果发布由标签触发，不经过合并，就在发布工作流里运行同一条 pytest 命令，并给部署任务加上 `needs: evals`，这样 eval 运行失败时就会跳过部署。

## 在 Pydantic Logfire 里跨多次运行，对 AI 智能体做回归测试

在 GitHub Actions 和 GitLab CI 里，Pydantic Evals 会给实验 span 加上 [CI 来源信息](https://pydantic.dev/docs/ai/evals/how-to/logfire-integration/#ci-provenance)：`vcs.ref.head.name` 和 `vcs.ref.head.revision` 记录分支和提交，`vcs.change.id` 记录拉取请求编号，`vcs.ref.base.name` 记录目标分支，`cicd.pipeline.run.url.full` 记录这次 CI 运行。在其他 CI 系统上，设置 `PYDANTIC_EVALS_GIT_BRANCH` 和 `PYDANTIC_EVALS_GIT_COMMIT_SHA`。我在本地就是这样做的。

每个用例 span 都带着它的断言，所以要在 [Pydantic Logfire](https://pydantic.dev/logfire) 里按分支统计坏回答，就要把每个用例和它所属的实验连接起来：

```sql
SELECT e.attributes->>'vcs.ref.head.name' AS branch,
       count(*) AS answers,
       sum(CASE WHEN c.attributes->'assertions'->'refund_decision_correct'->>'value' = 'false'
                  OR c.attributes->'assertions'->'follows_policy'->>'value' = 'false'
                THEN 1 ELSE 0 END) AS bad_answers
FROM records e
JOIN records c ON c.trace_id = e.trace_id AND c.span_name = 'case: {case_name}'
WHERE e.span_name = 'evaluate {name}'
  AND e.attributes->>'dataset_name' = 'support-agent'
GROUP BY branch
ORDER BY bad_answers
```

在上表那 24 次运行的时间范围内，它返回：

| branch | answers | bad_answers |
| --- | --- | --- |
| main | 384 | 0 |
| friendlier-replies | 384 | 4 |
| shorter-prompt | 384 | 5 |

评审给出的理由也在同一个 span 上。这条查询会列出每一条被标出的回复：

```sql
SELECT attributes->>'case_name' AS answer,
       attributes->'output'->>'reply' AS reply,
       attributes->'assertions'->'follows_policy'->>'reason' AS judge_reason
FROM records
WHERE span_name = 'case: {case_name}'
  AND attributes->'assertions'->'follows_policy'->>'value' = 'false'
```

来自更友善分支、用例为 `where-is-order` 的一行是这样的：回复的结尾是 “Replacement or refund options open if package lost or damaged,” 评审给出的理由是：“Policy says undelivered orders cannot be refunded yet, so this promises an exception the policy does not allow.”

这类记录正是新用例的来源。`stuck-in-transit` 和 `lost-package` 这两条用例，一开始并不在我的数据集里。更早的一次运行中，评审标出了一条 `where-is-order` 回复，它提出如果包裹丢失就退款，之后我才把这两条加进去。[evals 页面](https://pydantic.dev/logfire/evals) 展示了生产环境里同样的循环：把出了问题的那条追踪保存成数据集用例，它就会变成一项回归测试，之后的每一次改动都必须通过。

## 抓住一次罕见失败，需要跑多少次

更友善的提示词在 384 条回答里出现了 4 次坏回答，大约是 1%。按这个比例，一次 48 条回答的运行里至少出现一条坏回答的概率是 1 − 0.99⁴⁸ ≈ 38%。零容忍门禁在 8 次运行里拦住了它 3 次，和这个数字接近。一个拉取请求只会跑一次，所以大多数时候，这种回归会被合并进去。

教科书上的办法是让每次运行包含更多回答。要以 95% 的概率抓住一种每一百条回答出现一次的失败，一次运行大约需要 300 条：ln(0.05) / ln(0.99) ≈ 298。只有 16 条用例时，这相当于 `repeat=19`，也就是 304 条回答。于是我按这个设置又跑了五次门禁：`main` 和更友善的提示词各两次，较短的提示词一次。每次运行花费 0.90 美元，用时不到两分钟。

| 分支 | 坏回答 | 被拦住的运行 |
| --- | --- | --- |
| `main` | 608 条中 0 条 | 2 次中 0 次 |
| `friendlier-replies` | 608 条中 1 条 | 2 次中 1 次 |
| `shorter-prompt` | 304 条中 0 条 | 1 次中 0 次 |

这套算术假定失败率是固定的，可失败率变了。在 48 条回答的那些运行之后几分钟，提示词和模型都没变，更友善的提示词从 384 条里 4 次坏回答，变成了 608 条里 1 次；较短的提示词从 384 条里 5 次，变成了 304 条里一次也没有。它的 `final-sale-unused` 用例，之前在 24 条回答里错了 4 次。到了 `repeat=19`，它 19 次全部答对。增加重复次数会提高抓住罕见失败的机会，但重复多少次，都不能证明这种失败已经消失。

同一批数据还给出两个更省钱的办法。第一个是在失败扎堆的地方多加几条用例。更友善提示词在 48 条回答的运行里出现的 4 条坏回答中，有 2 条来自 `used-once`；较短提示词的 5 条坏回答中，有 4 条来自 `final-sale-unused`。在这些地方附近再补几条边界用例，能让一次回归有更多机会露出来，比反复重复那 12 条智能体从未答错的用例更有用。

第二个办法是：失败的 eval 任务，绝不要重试到通过为止。如果自动重试一次，只有两次运行都失败时，拉取请求才会被拦住。对更友善的提示词来说，这种情况发生的概率是 0.38 × 0.38 ≈ 14%。

零容忍在这里是安全的，因为 `main` 在 992 条回答里没有出现坏回答，所以门禁从未拦住没有改动的代码。照搬这个阈值之前，先在你自己的智能体上量一量：在 `main` 上把门禁跑几次，或者按计划定期跑，再根据看到的结果来定这条线。

## 更大规模的 CI/CD eval

[SentinelOne](https://pydantic.dev/case-studies/sentinelone) 在它的 Purple AI 智能体上使用这种做法：在 CI/CD 里用 Pydantic Evals 给它们打分，并在 Logfire 里追踪这些运行；在改动进入客户环境之前，由数百个评估器把住质量关。至于评估器本身怎么设计，先用代码检查，再让评审只做一件很窄的事，可以看 [Do evals the Airbnb way](https://pydantic.dev/articles/three-layer-evals-logfire)。发布上线之后，[在线 eval](https://pydantic.dev/articles/online-evals-pydantic-logfire) 会用同一批评估器给生产流量打分。

[Logfire evals 页面](https://pydantic.dev/logfire/evals) 介绍了托管数据集，以及怎样把候选版本和基线做比较。如果还在挑选平台，[7 款最佳 LLM 评估工具](https://pydantic.dev/articles/best-llm-evaluation-tools) 比较了各种选项。

## 来源

- 来源：转译自 Pydantic 官方文章 [Quality gates for AI agents: block a release when evals fail](https://pydantic.dev/articles/ai-agent-quality-gates)，作者 Laís Carvalho，2026-12-23 发布，页面标注阅读时间 10 分钟，栏目为 Pydantic Logfire、Pydantic Evals、Testing、CI/CD。页面标题另作 “AI agent quality gates: block releases when evals fail”，副题为 “Pydantic Evals in pytest as a required check, and zero failures on checks that cost money.” 非站内原创。
- 原文正文有 1 张图：24 次 eval 门禁运行在两种门禁下的结果图。本站已收录（原为 SVG，转为 PNG），图中文字保留英文，位置与原文一致。原文另有 3 张表格，已转为站内表格。正文没有视频。正文中间的 Logfire 推广卡片、作者头像、相关文章和页脚未译入。代码、命令、字段名和查询保持原文。链接保持原文。媒体文件存于本站 /research-media/2026-12-25-pydantic-ai-agent-quality-gates/。
- 资料截至 2026-12-25。英文正文、图表或链接页面若有更新，以原页为准。
- 版权归原作者所有。中文稿供阅读与讨论，不替代原文授权。
