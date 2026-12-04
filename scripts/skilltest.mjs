// 调参用：看几句真实人话会被派给谁。不是断言测试，是仪表盘。
//   node scripts/skilltest.mjs
//
// 期望写 '' 的是反例：不该派给任何 skill（该回落到提示词或直接反问）。
import { discoverSkills } from '../src/skills.mjs';
import { indexSkills, rankSkills, route } from '../src/dispatch.mjs';

const CASES = [
  // 该派出去的
  ['月光族怎么存钱，帮我理理财', 'money-coach'],
  ['剪个口播视频，把口癖和停顿去掉', 'chatcut-talking-head-guide'],
  ['帮我起几个小红书爆款标题', 'dbs-xhs-title'],
  ['做个软件产品宣传片', 'chatcut-app-promo-guide'],
  ['这条文案发出去有没有违规风险', 'dbs-content-risk-check'],
  ['把这段话改得像人说的，别那么 AI', 'dbs-speak-human'],
  ['这段话说得太书面了，帮我改口语一点', 'dbs-speak-human'],
  ['把视频里的人换成英文配音', 'chatcut-video-translation'],
  ['诊断一下我的商业模式', 'dbs-diagnosis'],
  ['零基础怎么系统地学一个课题', 'dbs-learning'],
  ['帮我把这段口播的废话剪掉', 'chatcut-talking-head-guide'],
  ['这个 App 怎么做个 30 秒广告', 'chatcut-ugc-ad-guide'],
  ['我想存钱，怎么开始', 'money-coach'],
  ['视频配个音，用温柔一点的声音', 'chatcut-voice'],
  ['给我做张产品海报', 'chatcut-image-gen'],
  // 反例：别硬派
  ['帮我写个周报', ''],
  ['解释一下量子纠缠', ''],
  ['明天北京天气怎么样', ''],
  ['帮我翻译这段英文', ''],
  ['这个 bug 怎么修', ''],
  ['推荐几本讲历史的书', ''],
  ['帮我订个会议室', ''],
];

const skills = discoverSkills();
const index = indexSkills(skills);
console.log(`skills on this machine: ${skills.length}\n`);

let pass = 0;
for (const [text, expect] of CASES) {
  const top = rankSkills(index, text, { top: 3 });
  const decision = route(text, { skillIndex: index, promptIndex: null, top: 3 });
  const got = decision.kind === 'skill' ? decision.skill.name : `(none/${decision.kind})`;
  const ok = expect ? got === expect : decision.kind !== 'skill';
  if (ok) pass++;
  console.log(`${ok ? '✓' : '✗'} ${text}`);
  console.log(`   ${expect ? `期望 ${expect}，` : ''}拿到 ${got}  把握 ${top[0]?.confidence ?? 0} 覆盖 ${top[0]?.coverage ?? 0}`);
  for (const t of top.slice(0, 3)) {
    console.log(`     - ${t.name.padEnd(32)} ${String(t.confidence).padEnd(5)} ${t.coverage}`);
  }
}
console.log(`\n${pass}/${CASES.length} 符合预期`);
