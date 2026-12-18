import test from "node:test";
import assert from "node:assert/strict";
import { EXAMPLES } from "../site/assets/js/brief.js";
import {
  PipelineError,
  designFingerprint,
  designSnapshot,
  runPipeline,
  sealApproval,
  sha256Hex,
  verifyApprovalRecord,
} from "../site/assets/js/agents.js";

test("五个角色定义完整且顺序明确", async () => {
  const { AGENTS } = await import("../site/assets/js/agents.js");
  assert.deepEqual(AGENTS.map((a) => a.id), ["listener", "designer", "cost", "gatekeeper", "controller"]);
  assert.equal(AGENTS.length, 5);
  for (const agent of AGENTS) {
    assert.ok(agent.name && agent.title && agent.description && agent.tools.length >= 2);
  }
});

test("一次真实运行：事件顺序、轨迹和推荐结果一致", async () => {
  const events = [];
  const run = await runPipeline({ text: EXAMPLES[0].brief, onEvent: (e) => events.push(e), delayMs: 0 });
  assert.equal(events.filter((e) => e.type === "agent:start").length, 4);
  assert.equal(events.filter((e) => e.type === "agent:done").length, 4);
  assert.equal(events.filter((e) => e.type === "agent:waiting").length, 1);
  assert.equal(events.at(-1).agentId, "controller");
  assert.deepEqual(run.trace.map((t) => t.agentId), ["listener", "designer", "cost", "gatekeeper"]);
  assert.ok(run.trace.every((t) => t.status === "done" && t.summary.length > 10));
  assert.equal(run.recommendedId, "candidate-strong");
  assert.equal(run.candidates.length, 3);
  assert.equal(run.input.productName, "雪松香薰蜡烛");
  assert.equal(run.parsed.fields.fragile, true);
  assert.match(run.runId, /^RUN-\d{8}-\d{6}-[A-Z0-9]{4}$/);
});

test("表单字段可作为自然语言缺失项的输入来源", async () => {
  const run = await runPipeline({
    text: "为品牌「白屿」设计一款「小夜灯」纸盒，成品尺寸 60×40×40 mm。",
    form: { weightG: 180, quantity: 200, fragile: false, hasLiner: false },
  });
  assert.equal(run.input.brand, "白屿");
  assert.equal(run.input.productName, "小夜灯");
  assert.equal(run.input.weightG, 180);
  assert.equal(run.input.quantity, 200);
  assert.ok(run.parsed.notes.some((n) => n.includes("未在文本中找到")));
});

test("非法输入被听需智能体拦截并给出可操作错误", async () => {
  const events = [];
  const badBrief = EXAMPLES[1].brief.replace("76×48×28", "9999×48×28").replace("110 g", "5000 g");
  await assert.rejects(
    () => runPipeline({ text: badBrief, onEvent: (e) => events.push(e) }),
    (error) => {
      assert.ok(error instanceof PipelineError);
      assert.equal(error.code, "INPUT_INVALID");
      assert.ok(error.messages.some((m) => m.includes("正面宽 L")));
      assert.ok(error.messages.some((m) => m.includes("1000 g")));
      return true;
    }
  );
  assert.ok(events.some((e) => e.type === "agent:error" && e.agentId === "listener"));
});

test("人工签核封存可验证的 SHA-256 指纹；篡改后验签失败", async () => {
  const run = await runPipeline({ text: EXAMPLES[0].brief });
  const record = await sealApproval({ run, candidateId: "candidate-strong", approver: "桂盛馨", role: "设计主理人", now: () => new Date("2026-12-18T10:00:00Z") });
  assert.match(record.recordId, /^HX-\d{8}-\d{6}-[0-9A-F]{4}$/);
  assert.equal(record.approver, "桂盛馨");
  assert.equal(record.role, "设计主理人");
  assert.match(record.designSha256, /^[0-9a-f]{64}$/);
  assert.equal(record.designSnapshot.candidate.tierId, "strong");
  assert.equal(record.designSnapshot.validation.decision, "ready");
  assert.deepEqual(record.acknowledgedWarningIds, []);
  assert.equal(await verifyApprovalRecord(record), true);
  const tampered = JSON.parse(JSON.stringify(record));
  tampered.designSnapshot.candidate.inside.L += 10;
  assert.equal(await verifyApprovalRecord(tampered), false);
});

test("相同设计得到相同指纹，不同签核人/时间不改变设计指纹", async () => {
  const run1 = await runPipeline({ text: EXAMPLES[0].brief });
  const run2 = await runPipeline({ text: EXAMPLES[0].brief });
  const s1 = designSnapshot(run1, "candidate-strong");
  const s2 = designSnapshot(run2, "candidate-strong");
  assert.equal(await designFingerprint(s1), await designFingerprint(s2));
  const r1 = await sealApproval({ run: run1, candidateId: "candidate-strong", approver: "桂盛馨" });
  const r2 = await sealApproval({ run: run2, candidateId: "candidate-strong", approver: "赵淞" });
  assert.equal(r1.designSha256, r2.designSha256);
  assert.notEqual(r1.recordId, r2.recordId);
});

test("否决方案不可签核；缺姓名/仅一字也不可签核", async () => {
  const run = await runPipeline({ text: EXAMPLES[0].brief });
  await assert.rejects(() => sealApproval({ run, candidateId: "candidate-lite", approver: "桂盛馨" }), /否决/);
  await assert.rejects(() => sealApproval({ run, candidateId: "candidate-strong", approver: "" }), /真实签核人姓名/);
  await assert.rejects(() => sealApproval({ run, candidateId: "candidate-strong", approver: "桂" }), /真实签核人姓名/);
  await assert.rejects(() => sealApproval({ run, candidateId: "not-exist", approver: "桂盛馨" }), /选择一个候选方案/);
});

test("有提醒项时必须显式确认，记录会列出已确认的警示编号", async () => {
  const run = await runPipeline({ form: { ...EXAMPLES[1].fields, fragile: true, hasLiner: false, weightG: 200 } });
  assert.equal(run.candidates.find((c) => c.id === "candidate-strong").validation.decision, "review");
  await assert.rejects(() => sealApproval({ run, candidateId: "candidate-strong", approver: "赵淞" }), /警示项/);
  const record = await sealApproval({ run, candidateId: "candidate-strong", approver: "赵淞", acknowledgedWarnings: true });
  assert.deepEqual(record.acknowledgedWarningIds, ["R04"]);
  assert.equal(await verifyApprovalRecord(record), true);
});

test("SHA-256 实现与标准测试向量一致", async () => {
  assert.equal(await sha256Hex("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
