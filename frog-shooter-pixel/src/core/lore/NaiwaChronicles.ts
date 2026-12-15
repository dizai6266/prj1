/**
 * 《奶蛙学》教材原典·章内分关串联微纪要
 * 严格取材自《捧腹大笑思想与奶蛙学概论》61 页原典章节：
 * 情绪代偿、黄桃罐头、衍生语(安迪/嘎嘎滴辣虾/卡脚先/无了)、潘多拉奶盒、
 * 绿园流动立牌九小时存活、沙河地下二层试飞、奶律听证、傅里叶级数绘蛙、
 * 西西弗奶与《奶托邦》、思考潮汐的奶月球、糖度定理与「奶蛙不叛」。
 * 语风克制、冷面学术、不尬喊口号、零弹窗打断操作。
 */

export interface ChapterChronicle {
  /** 主城与选关页显示的章节短题 */
  title: string;
  /** 第 2 关 Boss 登场冷幽默引线（甩锅/起题） */
  pos2Boss: string;
  /** 第 5 关半章小考 Boss 登场承接句（指路到 6/7 关） */
  pos5Boss: string;
  /** 第 6 关趣味过障/淘金轻横幅 */
  pos6Banner: string;
  /** 第 7 关机关试炼轻横幅 */
  pos7Banner: string;
  /** 第 10 关十关大坎 Boss 登场收束句 */
  pos10Boss: string;
  /** 第 10 关转阶段嘴炮 */
  pos10Phase: string;
  /** 本章 Boss 吃表情包大招时的原典短吐槽 */
  ultQuip: string;
}

export const NAIWA_CHAPTER_CHRONICLES: readonly ChapterChronicle[] = [
  {
    title: '情绪代偿与黄桃罐头案',
    pos2Boss: '罐头真不在我这，五关那只顺走了。',
    pos5Boss: '我只喝了半勺糖水，剩下的藏六关路障后了。',
    pos6Banner: '线索指向路障后：炸爆桶、绕锯片、轰开黄金罐头库！',
    pos7Banner: '踩立牌踏板呼唤双侧机关炮，穿激光阵直逼十关！',
    pos10Boss: '黄桃罐头已开封。你只是怕了。',
    pos10Phase: '按《奶律》，临时剥夺你大笑权三秒。',
    ultQuip: '安迪……这波情绪代偿确实绷不住了。'
  },
  {
    title: '衍生语田野调查：安迪与卡脚先',
    pos2Boss: '嘎嘎滴辣虾！谁把田野录音笔藏这了？',
    pos5Boss: '卡脚先！原声带刚被六关的锯片卷走了。',
    pos6Banner: '追回田野录音：连环引爆沼气桶，顺手扫空金库！',
    pos7Banner: '流星阵里踩立牌炮台，先让全场听见“安迪”！',
    pos10Boss: '众宾欢也，齐齐哈尔。十关口试现在开始。',
    pos10Phase: '卡脚先，第二段变调语音正在加载。',
    ultQuip: '无了，彻底无了，录音笔都笑震碎了。'
  },
  {
    title: '潘多拉奶盒扩散纪要',
    pos2Boss: '潘多拉奶盒不是我掀开的，别赖二关。',
    pos5Boss: '盒盖关不上了，多余的货全堆在六关赛道。',
    pos6Banner: '潘多拉奶盒溢流现场：炸开爆桶清障，收割黄金大箱！',
    pos7Banner: '激光封锁线已拉起，踩立牌踏板火力反制！',
    pos10Boss: '官方拉黑都拦不住扩散，你凭什么拦十关？',
    pos10Phase: '逆反认证生效：越打压，我含金量越高。',
    ultQuip: '喂，你打压反派打压得很开心啊。'
  },
  {
    title: '绿园立牌九小时存活录',
    pos2Boss: '立牌真不是我收的，听说只活了九小时。',
    pos5Boss: '我只负责把立牌搬去六关，找保安别找我。',
    pos6Banner: '流动立牌大迁徙：借爆桶炸穿路障，护送金库到手！',
    pos7Banner: '踩下立牌踏板，让全场见识校园流动立牌的火力！',
    pos10Boss: '十关门禁检查。流动立牌请出示公民编号。',
    pos10Phase: '存活倒计时归零，换二代立牌继续顶上。',
    ultQuip: '立牌倒了，但我的肉化作黄桃罐头。'
  },
  {
    title: '地下二层试飞与奶工程学',
    pos2Boss: '地下二层禁飞，你这编队报备了吗？',
    pos5Boss: '试飞样机溜进六关了，顺带滚了排压力桶。',
    pos6Banner: '奶工程学实测：点爆压力桶连环清排，冲终点金库！',
    pos7Banner: '进入激光风洞：踩踏板启双侧立牌炮，精准过障！',
    pos10Boss: '单片机已经调通。十关大坎请按电路图走位。',
    pos10Phase: '进入过载工况，模拟电路开始冒青烟。',
    ultQuip: '这大招不符合奶工程学安全规范。'
  },
  {
    title: '奶律听证：大笑权复议案',
    pos2Boss: '根据免责声明，本关不构成任何法律建议。',
    pos5Boss: '复议卷宗在六关金库里，有本事自己去拿。',
    pos6Banner: '证据保全行动：炸爆桶破路障，砸开终审金库箱！',
    pos7Banner: '流星庭审现场：踩立牌炮台维持秩序，极限闪避！',
    pos10Boss: '十关终审宣判：暂扣你的大笑权利终身。',
    pos10Phase: '驳回上诉。当庭追加一轮全屏弹幕。',
    ultQuip: '抗议无效，庭审现场已被笑声接管。'
  },
  {
    title: '奶数学：傅里叶级数绘蛙',
    pos2Boss: '用傅里叶级数一笔就能画完我，你先算算面积。',
    pos5Boss: '考研压轴题的答案藏在六关赛道尽头。',
    pos6Banner: '求奶蛙头面积的捷径：爆桶全清，终点金箱直接拿分！',
    pos7Banner: '激光坐标系已展开：踩立牌炮台做一次物理降维！',
    pos10Boss: '十关大考：奶蛙黄金比之下，你的走位不够收敛。',
    pos10Phase: '展开到高阶谐波，弹幕波形开始发散。',
    ultQuip: '级数不收敛了，我先在原地发散一下。'
  },
  {
    title: '奶哲学：西西弗奶与奶托邦',
    pos2Boss: '《奶托邦》里写过：根本就没有这样的地方。',
    pos5Boss: '推完这波我又要重推，西西弗奶都是这么过的。',
    pos6Banner: '别空想奶托邦了：炸穿路障，实打实砸爆黄金箱！',
    pos7Banner: '流星坠落周而复始，踩立牌踏板打破循环！',
    pos10Boss: '十关大坎周而复始。我们必须想象你是幸福的。',
    pos10Phase: '巨石滚回坡底，请重新审视你的走位。',
    ultQuip: '好吧，这一刻西西弗奶确实破防了。'
  },
  {
    title: '奶地理学：思考潮汐的奶月球',
    pos2Boss: '世界就是一个巨大的奶蛙，但你站错道了。',
    pos5Boss: '奶月球正在思考要不要引发潮汐，请稍候。',
    pos6Banner: '退潮淘金窗口：引爆沼气桶清场，直冲终点黄金箱！',
    pos7Banner: '潮汐引力扰动：踩立牌机关炮，穿激光阵稳住阵型！',
    pos10Boss: '潮汐已就位。今天连十关一起涨潮。',
    pos10Phase: '引力场翻转，陆地板块开始漂移。',
    ultQuip: '先别笑了，潮汐都被你震平了。'
  },
  {
    title: '糖度定理与奶蛙不叛',
    pos2Boss: '教材说只要糖度够，外形并不重要。',
    pos5Boss: '大家都在大笑，就不显得我糖了。',
    pos6Banner: '全员糖度巡游：炸翻压力桶，轰开终点黄金大宝箱！',
    pos7Banner: '奶体育打卡：你跑不过我你信吗？踩踏板火力全开！',
    pos10Boss: '十关终考：奶蛙不叛。看看你能不能笑到最后。',
    pos10Phase: '没有内卷，没有规矩条框，只有全屏弹幕。',
    ultQuip: '行，这波含糖量给到夯。'
  }
];

const FALLBACK_NORMAL_QUIPS: readonly string[] = [
  '大家都在大笑，就不显得我糖了。',
  '你跑不过我你信吗？',
  '安迪。先过我这一波再说。',
  '根本就没有这样的走位。你只是怕了。',
  '卡脚先，让我把这套弹幕放完。'
];

const FALLBACK_PHASE_QUIPS: readonly string[] = [
  '你只是怕了。第二形态已就位。',
  '众宾欢也，接下来认真打。',
  '安迪！把备用黄桃罐头全打开。',
  '卡脚先，真正的大考才刚开始。'
];

const FALLBACK_ULT_QUIPS: readonly string[] = [
  '安迪……这波大笑确实绷不住了。',
  '无了，防御架势直接笑散了。',
  '众宾欢也，齐齐哈尔。',
  '卡脚先！这大招含糖量超标了。'
];

export function getChapterChronicle(chapter: number): ChapterChronicle {
  const idx = ((Math.max(1, Math.floor(chapter)) - 1) % NAIWA_CHAPTER_CHRONICLES.length);
  return NAIWA_CHAPTER_CHRONICLES[idx];
}

export function getStageBossQuip(
  stageId: number,
  trigger: 'intro' | 'phase' | 'ult',
  seedOffset = 0
): string {
  const chapter = Math.floor((Math.max(1, stageId) - 1) / 10) + 1;
  const pos = ((Math.max(1, stageId) - 1) % 10) + 1;
  const ch = getChapterChronicle(chapter);

  if (trigger === 'intro') {
    if (pos === 2) return ch.pos2Boss;
    if (pos === 5) return ch.pos5Boss;
    if (pos === 10) return ch.pos10Boss;
    return FALLBACK_NORMAL_QUIPS[(stageId + chapter + seedOffset) % FALLBACK_NORMAL_QUIPS.length];
  }
  if (trigger === 'phase') {
    if (pos === 10) return ch.pos10Phase;
    return FALLBACK_PHASE_QUIPS[(stageId + chapter + seedOffset) % FALLBACK_PHASE_QUIPS.length];
  }
  if (pos === 2 || pos === 5 || pos === 10) return ch.ultQuip;
  return FALLBACK_ULT_QUIPS[(stageId + chapter + seedOffset) % FALLBACK_ULT_QUIPS.length];
}
