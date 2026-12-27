/* 力量训练手册 V2 · 离线模块化数据（无 fetch 依赖，支持 file:// 直开与 PWA 缓存） */
window.TRAINING_V2 = (function () {
  const WG_BASE = 'https://github.com/bryllim/workout-guide/tree/aac599224bb9780305239607ef98540b7e0ce389/packages/workout-guide/assets/';

  function wgFrames(slug) {
    return [
      `media/${slug}-1.webp`,
      `media/${slug}-2.webp`,
      `media/${slug}-3.webp`
    ];
  }

  function move(def) {
    const isCustom = def.source === 'custom';
    const frames = def.frames || wgFrames(def.id);
    return {
      id: def.id,
      name: def.name,
      en: def.en,
      part: def.part,
      pattern: def.pattern,
      equipment: def.equipment,
      cue: def.cue,
      tempo: def.tempo,
      steps: def.steps,
      mistake: def.mistake,
      alts: def.alts || [],
      note: def.note || '',
      frames,
      frameLabels: def.frameLabels || (frames.length === 2 ? ['起始位', '发力位'] : ['起始位', '中段控制', '动作顶峰']),
      source: isCustom ? 'custom' : 'wg',
      sourceUrl: isCustom ? '' : `${WG_BASE}${def.wgSlug || def.id}`
    };
  }

  const moves = [
    /* ── 胸部 ── */
    move({
      id: 'bench-press',
      name: '平板杠铃卧推',
      en: 'Flat Barbell Bench Press',
      part: '胸部',
      pattern: '水平推',
      equipment: '杠铃',
      cue: '脚踩实、肩胛沉稳，先调好安全杆高度。',
      tempo: '下放 2 秒 · 轻触下胸 · 稳定推起',
      steps: [
        '调好安全杆，双脚踩稳地面，肩胛轻收并贴实凳面。',
        '小臂尽量垂直地面，控制下放到下胸附近。',
        '双脚辅助稳住躯干，沿略向头侧的弧线推回锁定。'
      ],
      mistake: '杠铃在胸口反弹借力，或手肘过度外张导致耸肩。',
      alts: ['smith-incline-press', 'dumbbell-bench-press', 'machine-chest-press', 'incline-dumbbell-press']
    }),
    move({
      id: 'dumbbell-bench-press',
      name: '平板哑铃卧推',
      en: 'Dumbbell Bench Press',
      part: '胸部',
      pattern: '水平推',
      equipment: '哑铃',
      cue: '双臂独立控制，下放到胸两侧舒适深度。',
      tempo: '下放 2–3 秒 · 底端不停顿反弹 · 平稳推起',
      steps: [
        '双脚踩实，肩胛稳贴凳面，大臂与躯干呈约 45°。',
        '控制下放至哑铃接近胸两侧，感受胸肌拉伸。',
        '沿自然弧线向上推起，顶端不刻意撞铃。'
      ],
      mistake: '下放过深拉扯肩前侧，或顶端相互碰撞泄力。',
      alts: ['bench-press', 'machine-chest-press', 'incline-dumbbell-press']
    }),
    move({
      id: 'incline-dumbbell-press',
      name: '上斜哑铃卧推',
      en: 'Incline Dumbbell Press',
      part: '胸部',
      pattern: '斜向推',
      equipment: '哑铃',
      cue: '凳背低角度上斜（约 30°），别调太陡变成推肩。',
      tempo: '下放 2–3 秒 · 对准上胸 · 平稳推起',
      steps: [
        '靠背调至 25°–30°，双脚踩稳，臀背贴住凳面。',
        '哑铃对准上胸两侧缓慢下放，保持手腕中立。',
        '向正上方推至双手稳定，不耸肩。'
      ],
      mistake: '靠背角度太陡，负荷全转移到三角肌前束。',
      alts: ['smith-incline-press', 'machine-chest-press', 'dumbbell-bench-press', 'bench-press']
    }),
    move({
      id: 'smith-incline-press',
      name: '史密斯机上斜卧推',
      en: 'Smith Machine Incline Press',
      part: '胸部',
      pattern: '固定轨迹斜向推',
      equipment: '器械',
      cue: '凳背调约 30°，落点对准锁骨下两指，独自冲大重量最稳。',
      tempo: '下放 2–3 秒 · 轻触上胸 · 平稳推起',
      steps: [
        '把可调凳居中放进史密斯架内，靠背调至约 30°，先确认空杆落点在上胸锁骨下方。',
        '双脚踩实、肩胛沉稳贴垫，旋开挂钩，手肘略内收约 45° 控制下放至接近上胸。',
        '沿导轨向上推至肘部接近伸直不锁死，最后一组稳妥挂钩。'
      ],
      mistake: '凳子放太靠前或靠后导致落点压到脖子，或手肘外张超过肩线。',
      note: '史密斯机自带配重或空杆自重与自由杠铃不同，记录 kg 时建议始终统一按「总挂片重」或「含杆估算重」一种口径。',
      frameLabels: ['顶端起始', '下放中段', '上胸底端'],
      source: 'custom',
      alts: ['incline-dumbbell-press', 'bench-press', 'machine-chest-press', 'parallel-bar-dip']
    }),
    move({
      id: 'machine-chest-press',
      name: '固定器械推胸',
      en: 'Machine Chest Press',
      part: '胸部',
      pattern: '水平／斜向推',
      equipment: '器械',
      cue: '把座椅高度调到握把对准中下胸或上胸。',
      tempo: '推出 1 秒 · 回放 2–3 秒 · 保持张力',
      steps: [
        '先调座椅高度，确认握把在胸中线或上胸附近，肩背贴垫。',
        '沉肩向前推出，肘部不完全锁死。',
        '慢放回位，配重片轻触前立刻进入下一次。'
      ],
      mistake: '推到终点把肩胛往前顶离靠垫。',
      note: '健身房常见的平推或上斜推胸机都适用，按现场器械调节座椅即可。',
      alts: ['smith-incline-press', 'incline-dumbbell-press', 'dumbbell-bench-press', 'bench-press']
    }),
    move({
      id: 'pec-deck',
      name: '蝴蝶机夹胸',
      en: 'Pec Deck Fly',
      part: '胸部',
      pattern: '肩水平内收',
      equipment: '器械',
      cue: '固定肘微弯，用大臂向胸前合拢。',
      tempo: '合拢 1 秒 · 停顿 0.5 秒 · 展开 2–3 秒',
      steps: [
        '座椅调至握把与胸同高，后背贴稳靠垫，胸口微挺。',
        '保持肘部固定微弯，向胸前夹拢并短暂停顿。',
        '控制速度向两侧打开，肩前侧舒适即止。'
      ],
      mistake: '打开幅度过大拉伤肩前囊，或靠含胸耸肩硬挤。',
      alts: ['cable-fly', 'parallel-bar-dip', 'smith-incline-press', 'machine-chest-press']
    }),
    move({
      id: 'cable-fly',
      name: '绳索夹胸',
      en: 'Cable Fly',
      part: '胸部',
      pattern: '肩水平内收',
      equipment: '绳索',
      cue: '前后脚站稳，把绳索往胸前抱合而不是往前推。',
      tempo: '合拢 1 秒 · 控制打开 2–3 秒',
      steps: [
        '双侧滑轮调至胸肩之间高度，前后分脚站稳，躯干微前倾。',
        '肘部微弯锁定角度，双手沿弧线向胸前合拢。',
        '带着张力缓缓放回，全程稳住躯干不晃动。'
      ],
      mistake: '屈伸手肘做成推胸，或重心前后晃动借力。',
      alts: ['pec-deck', 'parallel-bar-dip', 'machine-chest-press', 'dumbbell-bench-press']
    }),

    /* ── 背部 ── */
    move({
      id: 'pull-up',
      name: '自重引体向上',
      en: 'Pull-Up',
      part: '背部',
      pattern: '垂直拉',
      equipment: '自重',
      cue: '先下沉肩胛，用手肘往腰侧拉。',
      tempo: '拉起 1 秒 · 顶峰停稳 · 下放 2–3 秒',
      steps: [
        '略宽于肩正握单杠，双腿微夹保持躯干稳定。',
        '先下沉肩胛，再把双肘向地面方向拉，下巴接近或过杠。',
        '控制速度缓慢下放至双臂接近伸直。'
      ],
      mistake: '蹬腿摆荡借力，或下放时直接自由落体。',
      note: '若单组做不满 6 次，可直接点「换动作」切到挂片分动高位下拉或高位下拉。',
      alts: ['plate-front-pulldown', 'lat-pulldown', 'plate-seated-row', 'seated-row']
    }),
    move({
      id: 'lat-pulldown',
      name: '高位下拉',
      en: 'Lat Pulldown',
      part: '背部',
      pattern: '垂直拉',
      equipment: '器械',
      cue: '大腿压实靠垫，横杆拉到锁骨与上胸附近。',
      tempo: '下拉 1 秒 · 停顿 0.5 秒 · 放回 2–3 秒',
      steps: [
        '调好压腿垫固定下肢，略宽于肩握住横杆，躯干微后倾约 10°。',
        '先沉肩，再用手肘向下带动横杆拉至上胸附近。',
        '控制配重缓慢向上送回，肩胛顺势上展。'
      ],
      mistake: '躯干大幅后仰借体重，或把横杆拉到颈后。',
      alts: ['plate-front-pulldown', 'pull-up', 'plate-seated-row', 'seated-row']
    }),
    move({
      id: 'plate-front-pulldown',
      name: '挂片分动高位下拉',
      en: 'Plate-Loaded Front Pulldown',
      part: '背部',
      pattern: '分动垂直拉',
      equipment: '器械',
      cue: '压稳大腿垫，沿弧形前下拉轨道把双肘收向肋侧，左右独立发力不代偿。',
      tempo: '下拉 1 秒 · 停顿 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '调好压腿垫稳住下肢，双手握住独立分动拉臂，挺胸沉肩预紧背阔肌。',
        '手肘主导沿器械前弧线向下向内拉至上胸侧方，感受两侧背阔肌同步收缩。',
        '控制速度缓慢向上送回至肩胛自然上展，不靠惯性猛拽。'
      ],
      mistake: '拉到一半身体大幅后仰，或左右手臂一快一慢发力不均。',
      note: '独立于绳索高位下拉单独记重（建议统一记总挂片重或单边挂片重），原则 03 渐进对比更准；也可单手交替练弱侧。',
      frameLabels: ['高位起始', '下拉中段', '顶峰夹背'],
      wgSlug: 'wide-grip-lat-pulldown',
      alts: ['lat-pulldown', 'pull-up', 'plate-seated-row', 'seated-row']
    }),
    move({
      id: 'seated-row',
      name: '坐姿绳索划船',
      en: 'Seated Cable Row',
      part: '背部',
      pattern: '水平拉',
      equipment: '绳索',
      cue: '坐直稳住躯干，肘贴身往肚脐下肋方向拉。',
      tempo: '后拉 1 秒 · 夹背 0.5 秒 · 前放 2 秒',
      steps: [
        '双脚踩稳踏板，膝盖微屈，腰背挺直坐稳。',
        '肘部贴近身体向后拉，把手靠向下肋附近，感受中背收紧。',
        '控制向前送回，保持腰椎稳定不圆背。'
      ],
      mistake: '像划船机一样大幅前后晃腰借力。',
      alts: ['plate-seated-row', 'chest-supported-row', 't-bar-row', 'barbell-row']
    }),
    move({
      id: 't-bar-row',
      name: 'T杠划船',
      en: 'T-Bar Row',
      part: '背部',
      pattern: '水平拉',
      equipment: '器械',
      cue: '有胸垫就贴实胸垫，手肘向后上方拉起。',
      tempo: '拉起 1 秒 · 停顿 0.5 秒 · 下放 2 秒',
      steps: [
        '踩稳踏板，若有胸托则把胸口贴实；无胸托时屈髋固定背部。',
        '收紧肩胛，手肘向后带动把手拉向躯干。',
        '平稳下放到手臂伸展，全程不甩腰。'
      ],
      mistake: '重量太大导致弓背、耸肩或只做半程。',
      alts: ['plate-seated-row', 'chest-supported-row', 'seated-row', 'barbell-row']
    }),
    move({
      id: 'barbell-row',
      name: '俯身杠铃划船',
      en: 'Barbell Row',
      part: '背部',
      pattern: '水平拉',
      equipment: '杠铃',
      cue: '屈髋锁住下背角度，杠铃贴近大腿拉向下肋。',
      tempo: '拉起 1 秒 · 停稳 · 下放 2 秒',
      steps: [
        '双脚与肩同宽，屈髋俯身约 45°，核心绷紧固定脊柱。',
        '双肘向后上方拉动杠铃至下肋附近。',
        '控制速度下放，躯干角度始终保持一致。'
      ],
      mistake: '每次拉起都伴随起身甩腰，导致下背疲劳过大。',
      note: '若下肢日或 10 km 跑后下背偏累，建议换挂片坐姿胸托划船或俯身胸托划船。',
      alts: ['plate-seated-row', 'chest-supported-row', 'seated-row', 't-bar-row']
    }),
    move({
      id: 'chest-supported-row',
      name: '俯身胸托划船',
      en: 'Chest-Supported Row',
      part: '背部',
      pattern: '水平拉',
      equipment: '器械',
      cue: '胸贴稳斜凳或器械垫，把下背负担降到最低。',
      tempo: '后拉 1 秒 · 停顿 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '俯身贴稳上斜凳或胸托划船机，双脚踩地稳住身体。',
        '自然悬垂双臂，先收肩胛再向后拉起哑铃或握把。',
        '控制下放至背部充分伸展。'
      ],
      mistake: '拉起时胸口离开靠垫，或耸肩用斜方肌代偿。',
      note: '对跑者和下背容易疲劳的日子非常友好。',
      alts: ['plate-seated-row', 'seated-row', 't-bar-row', 'one-arm-dumbbell-row']
    }),
    move({
      id: 'plate-seated-row',
      name: '挂片坐姿胸托划船',
      en: 'Plate-Loaded Iso-Lateral Row',
      part: '背部',
      pattern: '分动胸托水平拉',
      equipment: '器械',
      cue: '胸口全程压稳靠垫、双脚踩实踏板，对握打中下背与背阔，横握打上背菱形肌。',
      tempo: '后拉 1 秒 · 夹背停 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '调好座椅高度使胸垫顶住胸骨中段，双脚踩稳踏板，双手握紧独立分动握把（窄对握或宽横握）。',
        '先下沉并后收肩胛，手肘贴近或略外展向后拉至肋侧，胸口始终不离开靠垫。',
        '有控制地向前送回至肩胛充分伸展，再进入下一次。'
      ],
      mistake: '后拉时挺腰仰身让胸口离垫，或耸肩用上斜方肌硬拽。',
      note: '下背负担极低，适合跑完步后照常冲背部重量；建议统一按总挂片重或单边挂片重记录。',
      frameLabels: ['前伸起始', '后拉中段', '顶峰夹背'],
      wgSlug: 'machine-row',
      alts: ['seated-row', 'chest-supported-row', 'one-arm-dumbbell-row', 't-bar-row']
    }),
    move({
      id: 'one-arm-dumbbell-row',
      name: '单臂哑铃划船',
      en: 'One-Arm Dumbbell Row',
      part: '背部',
      pattern: '单侧水平拉',
      equipment: '哑铃',
      cue: '一手扶凳稳住躯干，肘贴身往髋部口袋方向弧线拉起。',
      tempo: '拉起 1 秒 · 顶峰停 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '单手扶稳平凳或哑铃架，双脚前后站稳或同侧膝手撑凳，脊柱中立。',
        '先沉肩，手肘沿着体侧向髋部后上方拉起哑铃，感受背阔肌收缩。',
        '有控制地垂直下放至肩胛自然前展，做完换侧。'
      ],
      mistake: '靠大幅扭腰把重量甩上去，或手肘外张变成练后束。',
      note: '单侧补齐左右背力差，器械高峰期几乎不用排队。',
      alts: ['chest-supported-row', 'seated-row', 't-bar-row']
    }),
    move({
      id: 'straight-arm-pulldown',
      name: '绳索直臂下压',
      en: 'Straight-Arm Pulldown',
      part: '背部',
      pattern: '肩伸孤立',
      equipment: '绳索',
      cue: '手肘微屈锁定，靠背阔肌把直杆或绳索弧线压向大腿前侧。',
      tempo: '下压 1 秒 · 停顿 0.5 秒 · 控回 2–3 秒',
      steps: [
        '高位滑轮装直杆或绳索，退后一步微屈髋前倾，核心绷紧。',
        '双臂近乎伸直（肘微弯锁死），用腋下和背阔肌发力把把手弧线下压至大腿前。',
        '控制配重慢慢上抬至头顶前上方，充分拉长背阔肌。'
      ],
      mistake: '手肘反复屈伸做成三头下压，或耸肩圆背借体重压下去。',
      note: '背部训练日极佳的收尾孤立动作，几乎不额外消耗二头和握力。',
      alts: ['lat-pulldown', 'seated-row', 'pull-up']
    }),

    /* ── 肩部 ── */
    move({
      id: 'seated-dumbbell-press',
      name: '坐姿哑铃推肩',
      en: 'Seated Dumbbell Press',
      part: '肩部',
      pattern: '垂直推',
      equipment: '哑铃',
      cue: '凳背接近直立（约 80°），小臂保持垂直，肘略前收。',
      tempo: '推起 1 秒 · 下放 2–3 秒',
      steps: [
        '靠背调至略微后仰（约 80°），双脚踩实，腰背轻贴靠垫。',
        '哑铃置于耳侧略前方，保持小臂垂直，向上推起。',
        '控制下放到耳朵附近，避免猛坠。'
      ],
      mistake: '过度挺腰拱背，把推肩做成上斜卧推。',
      alts: ['overhead-press', 'arnold-press', 'upright-row', 'cable-lateral-raise']
    }),
    move({
      id: 'overhead-press',
      name: '站姿小杠铃推举',
      en: 'Standing Barbell Overhead Press',
      part: '肩部',
      pattern: '垂直推',
      equipment: '杠铃',
      cue: '臀腹夹紧锁骨盆，杆贴鼻尖前直上推起，头在杆过头后顺势微前探。',
      tempo: '推起 1 秒 · 顶端稳停 · 下放 2 秒',
      steps: [
        '双手略宽于肩握住 15–20 kg 固定直杆或自由杠铃，杠置于锁骨前方，小臂垂直地面。',
        '双脚与肩同宽踩稳，夹臀收紧核心，垂直向上推起至手臂伸直、杆落在耳朵正上方。',
        '有控制地沿原路下放回锁骨前，避免猛砸胸口。'
      ],
      mistake: '借弯膝蹬腿甩起或腰椎大幅反弓，把推肩做成上斜推胸。',
      note: '直接用健身房 20 kg 固定直杆就能站姿开练，兼顾核心抗伸展与前中束力量。',
      frameLabels: ['锁骨起始', '推举中段', '头顶锁定'],
      wgSlug: 'overhead-press',
      alts: ['seated-dumbbell-press', 'arnold-press', 'upright-row']
    }),
    move({
      id: 'upright-row',
      name: '宽握小杠铃提拉',
      en: 'Wide-Grip Upright Row',
      part: '肩部',
      pattern: '肩外展提拉',
      equipment: '杠铃',
      cue: '一定要宽握（约 1.3–1.5 倍肩宽），手肘领向两侧、拉到胸口/腋下高度即止，不耸肩。',
      tempo: '提拉 1 秒 · 顶峰停 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '用比肩宽出一掌的握距握住 15–20 kg 固定曲杆或直杆，沉肩挺胸站稳。',
        '保持手腕中立，以双肘向两侧外上方带动杆身贴近躯干拉起至上胸/腋下高度（大臂约齐平或略低于肩）。',
        '停顿半秒感受三角肌中束发酸，再有控制地慢放至大腿前侧。'
      ],
      mistake: '握距过窄或硬拉到下巴高度、耸肩挤上斜方肌，容易诱发肩峰撞击不适。',
      note: '护肩口诀：宁宽勿窄、宁低勿高。用曲杆对腕关节更友好；肩前侧若有弹响或刺痛直接切回绳索侧平举。',
      frameLabels: ['自然下垂', '提拉中段', '胸高顶峰'],
      wgSlug: 'upright-row',
      alts: ['cable-lateral-raise', 'lateral-raise', 'overhead-press', 'seated-dumbbell-press']
    }),
    move({
      id: 'arnold-press',
      name: '阿诺德推举',
      en: 'Arnold Press',
      part: '肩部',
      pattern: '旋转垂直推',
      equipment: '哑铃',
      cue: '用比常规推肩略轻的重量，边推边平滑旋转。',
      tempo: '旋转推起 1.5 秒 · 原路回转下放 2.5 秒',
      steps: [
        '坐稳，哑铃举在胸肩前方，掌心朝向自己。',
        '向上推起的同时平稳外旋手腕，推至顶端掌心朝前。',
        '沿原轨迹边内旋边控制回落。'
      ],
      mistake: '重量过大导致腰部后仰，或旋转节奏僵硬卡顿。',
      alts: ['seated-dumbbell-press', 'overhead-press', 'upright-row', 'lateral-raise']
    }),
    move({
      id: 'cable-lateral-raise',
      name: '单臂绳索侧平举',
      en: 'Cable Lateral Raise',
      part: '肩部',
      pattern: '肩外展',
      equipment: '绳索',
      cue: '滑轮调至手腕或低位，手肘领着向斜前方抬至肩高。',
      tempo: '抬起 1 秒 · 停顿 0.5 秒 · 放回 2 秒',
      steps: [
        '侧身站立，滑轮调至低位或手腕高，非工作手轻扶立柱稳住身体。',
        '肘部微弯，以手肘带动手臂向外斜前约 20° 抬到肩高附近。',
        '控制速度慢慢放回，保持持续张力。'
      ],
      mistake: '耸肩借斜方肌，或躯干侧摆把配重甩起来。',
      alts: ['upright-row', 'lateral-raise', 'face-pull', 'seated-dumbbell-press']
    }),
    move({
      id: 'lateral-raise',
      name: '哑铃侧平举',
      en: 'Dumbbell Lateral Raise',
      part: '肩部',
      pattern: '肩外展',
      equipment: '哑铃',
      cue: '宁轻勿重，肘微弯，抬到略低于或齐肩即可。',
      tempo: '抬起 1 秒 · 控停 0.5 秒 · 下放 2 秒',
      steps: [
        '双手持轻哑铃自然垂于体侧偏前，核心稳住。',
        '手肘主导将哑铃向两侧略前抬至肩高附近。',
        '缓慢回落至大腿外侧，不靠惯性甩动。'
      ],
      mistake: '耸肩、躯干晃动，或举过头顶。',
      alts: ['cable-lateral-raise', 'upright-row', 'seated-dumbbell-press', 'face-pull']
    }),
    move({
      id: 'face-pull',
      name: '绳索面拉',
      en: 'Cable Face Pull',
      part: '肩部',
      pattern: '后束与肩外旋',
      equipment: '绳索',
      cue: '滑轮调到额头至上胸高，双头绳拉向眉心两侧并主动外旋拳背朝后。',
      tempo: '后拉外旋 1 秒 · 顶峰停 1 秒 · 慢放 2 秒',
      steps: [
        '双头绳挂龙门架高位或额头高，拇指朝向自己握住绳结，退后两步站稳。',
        '沉肩不耸起，将绳尾向额头与双耳两侧拉开，终点像做“展示二头肌”一样让拳背朝后。',
        '顶峰夹紧肩后束与肩胛 1 秒，再带控制前放至双臂伸展。'
      ],
      mistake: '重量过重变成靠身体后倒硬拽，或手肘压太低丢了肩外旋。',
      note: '卧推和伏案后的护肩王牌：用小重量高次数打质量，把圆肩和肩袖外旋一次补齐。',
      frameLabels: ['前伸起始', '后拉中段', '外旋顶峰'],
      wgSlug: 'face-pull',
      alts: ['reverse-pec-deck', 'rear-delt-fly', 'cable-lateral-raise']
    }),
    move({
      id: 'reverse-pec-deck',
      name: '反向蝴蝶机飞鸟',
      en: 'Reverse Pec Deck',
      part: '肩部',
      pattern: '水平外展',
      equipment: '器械',
      cue: '沉肩、胸贴垫，向两侧推开而不是往后夹死肩胛。',
      tempo: '打开 1 秒 · 停顿 0.5 秒 · 回位 2–3 秒',
      steps: [
        '面向靠垫坐稳，握把高度接近肩部，双臂前伸微屈肘。',
        '保持沉肩，用三角肌后束带动双臂向两侧画弧打开。',
        '控制速度回到起始位，全程不耸肩。'
      ],
      mistake: '重量过大变成靠甩背和夹斜方肌硬扯。',
      alts: ['face-pull', 'rear-delt-fly', 'cable-lateral-raise', 'lateral-raise']
    }),
    move({
      id: 'rear-delt-fly',
      name: '俯身哑铃反向飞鸟',
      en: 'Rear Delt Fly',
      part: '肩部',
      pattern: '水平外展',
      equipment: '哑铃',
      cue: '选小哑铃，屈髋稳住上身，轻巧展开双臂。',
      tempo: '展开 1 秒 · 缓慢下放 2 秒',
      steps: [
        '屈髋俯身（或俯卧上斜凳），哑铃垂于肩下，肘微弯。',
        '保持沉肩，将手臂向两侧展开至与躯干大致齐平。',
        '带着控制慢慢放下。'
      ],
      mistake: '重量过重，曲肘角度变大做成俯身划船。',
      alts: ['face-pull', 'reverse-pec-deck', 'cable-lateral-raise', 'lateral-raise']
    }),

    /* ── 二头 ── */
    move({
      id: 'ez-bar-curl',
      name: '曲杆杠铃弯举',
      en: 'EZ-Bar Curl',
      part: '二头',
      pattern: '肘屈曲',
      equipment: '杠铃',
      cue: '大臂稳夹体侧，腕关节顺着曲杆角度保持中立，不靠晃腰借力。',
      tempo: '弯举 1 秒 · 顶峰停 0.5 秒 · 下放 2–3 秒',
      steps: [
        '与肩同宽握住曲杆内侧或外侧弯折处，双脚与肩同宽站稳，核心收紧。',
        '大臂固定贴近体侧，发力弯曲手肘将曲杆举至胸前高度。',
        '控制速度缓慢下放至手臂接近伸直，底端不弹起。'
      ],
      mistake: '上举时借腰部后仰甩杠，或手肘大幅往前顶起。',
      note: '比直杆对手腕和前臂更友好，适合作为二头主项。',
      alts: ['preacher-curl', 'bicep-curl', 'cable-curl', 'hammer-curl']
    }),
    move({
      id: 'preacher-curl',
      name: '牧师凳曲杆弯举',
      en: 'Preacher EZ-Bar Curl',
      part: '二头',
      pattern: '锁定大臂肘屈曲',
      equipment: '杠铃',
      cue: '腋窝卡稳垫沿、大臂全程贴垫，底端留轻微弯度不完全猛砸伸直。',
      tempo: '弯举 1 秒 · 顶峰停 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '调好座椅高度使腋窝舒服卡在斜垫上沿，双手握住曲杆，大臂背面贴实斜垫。',
        '保持肩部下沉与大臂贴垫不动，发力将曲杆向上弯举至小臂接近垂直。',
        '有控制地慢放至肘部接近伸直（留约 10° 缓冲保护二头远端肌腱），再拉起。'
      ],
      mistake: '底端瞬间泄力猛抻肘关节，或弯举时耸肩把屁股抬离坐垫借力。',
      note: '杜绝晃腰借力，和「上斜哑铃弯举」刚好形成短头峰值与长头拉伸的黄金互补。',
      frameLabels: ['底端起始', '弯举中段', '顶峰收缩'],
      wgSlug: 'preacher-curl',
      alts: ['ez-bar-curl', 'incline-dumbbell-curl', 'bicep-curl', 'cable-curl']
    }),
    move({
      id: 'bicep-curl',
      name: '站姿哑铃弯举',
      en: 'Dumbbell Bicep Curl',
      part: '二头',
      pattern: '肘屈曲',
      equipment: '哑铃',
      cue: '掌心朝上（或边举边旋后），肘部稳在体侧不前后乱晃。',
      tempo: '弯举 1 秒 · 顶峰挤压 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '双手持哑铃自然垂于体侧，沉肩挺胸，双脚踩稳。',
        '保持大臂稳定，双侧同步或交替弯举至肩前高度，顶峰轻旋小指朝内。',
        '带着张力慢慢下放回底端，全程不耸肩。'
      ],
      mistake: '靠惯性摆臂甩起哑铃，或下放直接自由落体。',
      alts: ['preacher-curl', 'ez-bar-curl', 'incline-dumbbell-curl', 'cable-curl']
    }),
    move({
      id: 'incline-dumbbell-curl',
      name: '上斜哑铃弯举',
      en: 'Incline Dumbbell Curl',
      part: '二头',
      pattern: '长头拉伸肘屈曲',
      equipment: '哑铃',
      cue: '凳背调至约 45°–60°，大臂自然垂在躯干后方，充分拉长二头长头。',
      tempo: '弯举 1 秒 · 停顿 0.5 秒 · 慢放 3 秒',
      steps: [
        '仰卧在 45°–60° 上斜凳上，肩背贴稳凳面，双臂自然垂于身侧略后方。',
        '尽量保持手肘停在躯干后侧，只动小臂向上弯举至顶峰。',
        '缓慢下放至底端充分拉伸，再进入下一次。'
      ],
      mistake: '弯举时手肘大幅前移，失去上斜位带来的拉伸刺激。',
      note: '用比站姿弯举略轻 20% 的重量，泵感和拉伸感会非常明显。',
      alts: ['preacher-curl', 'bicep-curl', 'cable-curl', 'ez-bar-curl']
    }),
    move({
      id: 'hammer-curl',
      name: '哑铃锤式弯举',
      en: 'Hammer Curl',
      part: '二头',
      pattern: '中立握肘屈曲',
      equipment: '哑铃',
      cue: '掌心全程相对（对握），兼顾肱肌与前臂，把上臂围度撑起来。',
      tempo: '弯举 1 秒 · 顶峰停 0.5 秒 · 下放 2 秒',
      steps: [
        '双手对握哑铃垂于体侧，大臂贴近躯干，手腕保持中立不折腕。',
        '保持掌心相对，将哑铃沿体前垂直举至肩前高度。',
        '有控制地慢慢放回大腿外侧。'
      ],
      mistake: '重量太大靠耸肩甩身借力，或手腕往内勾。',
      alts: ['preacher-curl', 'cable-curl', 'bicep-curl', 'ez-bar-curl']
    }),
    move({
      id: 'cable-curl',
      name: '低位绳索弯举',
      en: 'Cable Curl',
      part: '二头',
      pattern: '持续张力肘屈曲',
      equipment: '绳索',
      cue: '滑轮调至最低位，利用绳索方向让全程底部和顶部都不断张力。',
      tempo: '弯举 1 秒 · 顶峰停 0.5 秒 · 放回 2–3 秒',
      steps: [
        '低位滑轮装直杆、曲杆或双头绳，退后半步站稳，双肘贴近体侧。',
        '核心收紧不后仰，平滑向上弯举至大臂与小臂充分折叠。',
        '慢慢放回至接近伸直，配重片轻触前进入下一次。'
      ],
      mistake: '离滑轮太近或靠身体后倾拉动配重。',
      alts: ['preacher-curl', 'ez-bar-curl', 'bicep-curl', 'hammer-curl']
    }),

    /* ── 三头 ── */
    move({
      id: 'rope-tricep-pushdown',
      name: '绳索三头下压',
      en: 'Rope Tricep Pushdown',
      part: '三头',
      pattern: '肘伸展',
      equipment: '绳索',
      cue: '大臂夹紧躯干不动，压到最底端顺势把双头绳微微向两侧分开。',
      tempo: '下压 1 秒 · 底端定格 0.5 秒 · 回放 2 秒',
      steps: [
        '高位滑轮装双头绳，躯干微微前倾，双肘夹稳在腰肋两侧。',
        '仅靠前臂发力向下压直手臂，在最底端把绳尾向大腿两侧略微撕开。',
        '控制速度缓缓回放到小臂略高于水平位，大臂始终不动。'
      ],
      mistake: '靠含胸压体重往下怼，或上放时手肘被拉得老高。',
      note: '三头最稳的起步与孤立动作，几乎所有健身房龙门架都能做。',
      alts: ['parallel-bar-dip', 'overhead-tricep-extension', 'dumbbell-skull-crusher', 'bench-dip']
    }),
    move({
      id: 'overhead-tricep-extension',
      name: '绳索过顶臂屈伸',
      en: 'Overhead Tricep Extension',
      part: '三头',
      pattern: '过顶长头肘伸展',
      equipment: '绳索',
      cue: '背对滑轮前后脚站稳，双肘指向斜前上方，专注拉伸三头长头。',
      tempo: '伸直 1 秒 · 慢控折回 2–3 秒',
      steps: [
        '滑轮调至肩高或略低，装双头绳后背对龙门架，前后分脚前倾站稳。',
        '大臂固定在耳侧斜前上方，发力向前上方伸直双肘锁定三头。',
        '有控制地折回至头后充分拉伸，全程稳住核心不塌腰。'
      ],
      mistake: '腰椎反弓代偿，或双肘向外张得过宽压迫肘关节。',
      note: '手臂过顶时三头肌长头拉伸最充分，对上臂后侧围度增益最大。',
      alts: ['dumbbell-skull-crusher', 'parallel-bar-dip', 'rope-tricep-pushdown', 'close-grip-bench-press']
    }),
    move({
      id: 'dumbbell-skull-crusher',
      name: '哑铃仰卧臂屈伸',
      en: 'Dumbbell Skull Crusher',
      part: '三头',
      pattern: '仰卧肘伸展',
      equipment: '哑铃',
      cue: '大臂略微向头顶方向倾斜约 15°，让底端和顶端都有张力。',
      tempo: '下放 2–3 秒 · 稳定伸直 1 秒',
      steps: [
        '仰卧平凳，双脚踩实，双手对握哑铃举在胸肩上方并略向头侧倾斜。',
        '固定大臂角度，缓慢屈肘将哑铃下放至耳侧太阳穴附近。',
        '三头肌发力向上伸直手臂，保持肘尖稳定不乱晃。'
      ],
      mistake: '重量太重砸向额头，或下放时肘尖外撇过大。',
      alts: ['parallel-bar-dip', 'overhead-tricep-extension', 'rope-tricep-pushdown', 'close-grip-bench-press']
    }),
    move({
      id: 'close-grip-bench-press',
      name: '窄距杠铃卧推',
      en: 'Close-Grip Bench Press',
      part: '三头',
      pattern: '窄距水平推',
      equipment: '杠铃',
      cue: '握距约与肩同宽（别窄到挤手腕），手肘贴近躯干下放。',
      tempo: '下放 2 秒 · 轻触下胸 · 有力推起',
      steps: [
        '设好安全杆，与肩同宽握杠（比常规卧推略窄），脚踩实肩胛稳住。',
        '肘部贴近身体两侧缓慢下放至下胸附近，保持小臂垂直。',
        '靠三头肌与胸肌协同垂直推回锁定。'
      ],
      mistake: '双手握得太近导致手腕翻折疼痛，或手肘外张。',
      note: '能上大重量的三头复合主项，适合手臂日打头阵。',
      alts: ['parallel-bar-dip', 'rope-tricep-pushdown', 'dumbbell-skull-crusher', 'bench-dip']
    }),
    move({
      id: 'parallel-bar-dip',
      name: '双杠臂屈伸',
      en: 'Parallel Bar Dip',
      part: '三头',
      pattern: '自重复合垂直推',
      equipment: '自重',
      cue: '沉肩稳住肩胛；躯干直立偏打三头，微前倾 15°–20° 兼顾下胸。',
      tempo: '下放 2 秒 · 肘约 90° 停稳 · 有力推起',
      steps: [
        '双手撑稳双杠，手臂伸直、主动沉肩远离耳朵，双膝微屈交叠脚踝稳住身体。',
        '手肘向后下方弯曲控制下放，直到大臂接近平行地面（肩前侧舒适即止）。',
        '三头与胸肌协同发力推回顶端，全程不耸肩、不猛坠反弹。'
      ],
      mistake: '下放过深压迫肩前囊，或底端耸肩塌腰借摆腿惯性弹起。',
      note: '比凳上臂屈伸更护肩且上限高：留空重量即记「自重 × 次数」，日后加负重腰带挂片可直接填 kg。',
      frameLabels: ['顶端支撑', '下放中段', '平行底端'],
      source: 'custom',
      alts: ['close-grip-bench-press', 'rope-tricep-pushdown', 'cable-fly', 'bench-dip']
    }),
    move({
      id: 'bench-dip',
      name: '凳上臂屈伸',
      en: 'Bench Dip',
      part: '三头',
      pattern: '自重垂直推',
      equipment: '自重',
      cue: '沉肩、背紧贴凳沿垂直下放，下到肘约 90° 即起，别探肩。',
      tempo: '下放 2 秒 · 推起 1 秒',
      steps: [
        '双手撑稳平凳边缘、指尖朝前，屈膝踩地（进阶可伸直双腿）。',
        '先下沉肩胛，手肘向正后方弯曲，背部贴着凳沿垂直下放至大臂接近水平。',
        '三头肌发力推回顶端，全程不耸肩。'
      ],
      mistake: '臀部离凳太远或下放过深，把压力全顶在肩前囊上。',
      alts: ['parallel-bar-dip', 'rope-tricep-pushdown', 'close-grip-bench-press', 'dumbbell-skull-crusher']
    }),

    /* ── 腿部 ── */
    move({
      id: 'squat',
      name: '杠铃深蹲',
      en: 'Barbell Back Squat',
      part: '腿部',
      pattern: '双腿蹲',
      equipment: '杠铃',
      cue: '全脚掌三点踩稳，膝盖沿脚尖方向走。',
      tempo: '吸气稳核心 · 下蹲 2–3 秒 · 稳起呼气',
      steps: [
        '先设好安全杆；出杠站稳，大脚趾根、小脚趾根、脚跟三点压实地面。',
        '吸气收紧腹压，髋膝同步屈曲下蹲至舒适深度（大腿接近平行地面）。',
        '全脚掌均匀蹬地站起，膝盖不向内塌。'
      ],
      mistake: '脚跟抬起、膝盖内扣，或在底部泄力反弹。',
      note: '力量日穿 Adidas Dropset Pro 支撑稳，正式组前做 2–3 组空杆/轻重量递增热身。',
      alts: ['v-squat', 'smith-machine-squat', 'hack-squat', 'leg-press', 'goblet-squat']
    }),
    move({
      id: 'hack-squat',
      name: '哈克深蹲',
      en: 'Hack Squat',
      part: '腿部',
      pattern: '固定轨迹蹲',
      equipment: '器械',
      cue: '肩背与骨盆贴紧靠垫，脚跟不离踏板。',
      tempo: '下放 2–3 秒 · 底端稳停 · 推回',
      steps: [
        '肩背与下背贴实靠垫，双脚放踏板中下部，打开安全销。',
        '沿轨道控制下放到大腿接近或略低于水平，膝盖对准脚尖。',
        '全脚掌发力沿轨道推回，膝关节顶端留轻微余量不锁死。'
      ],
      mistake: '下到底时臀部卷起离垫，或膝盖锁死猛撞。',
      alts: ['v-squat', 'smith-machine-squat', 'leg-press', 'squat']
    }),
    move({
      id: 'v-squat',
      name: '摆臂深蹲机（V-Squat）',
      en: 'V-Squat Machine',
      part: '腿部',
      pattern: '弧线固定轨迹蹲',
      equipment: '器械',
      cue: '肩贴紧护垫、全脚掌压实斜踏板，顺着摆臂自然弧线蹲起；也可面朝靠垫反站偏打臀腿后链。',
      tempo: '下蹲 2–3 秒 · 底端稳停 · 全脚掌推起',
      steps: [
        '背靠垫面、双肩抵实肩垫，双脚与肩同宽踩稳斜踏板，起身解开保险杆。',
        '沿摆臂弧线控制屈髋屈膝下蹲至大腿接近或略低于踏板平行位，脚跟全程不离板。',
        '全脚掌均匀蹬板推回，顶端膝盖保留微屈不锁死，结束扣紧保险。'
      ],
      mistake: '脚站太靠下导致脚跟翘起顶膝，或底部松核心猛撞限位块。',
      note: '弧线轨迹比直线哈克更贴合髋膝联动，护膝又省腰；记录 kg 时按总挂片重或单边挂片重统一记即可。',
      frameLabels: ['站立起始', '下蹲中段', '底部承重'],
      source: 'custom',
      alts: ['hack-squat', 'smith-machine-squat', 'squat', 'leg-press']
    }),
    move({
      id: 'smith-machine-squat',
      name: '史密斯机深蹲',
      en: 'Smith Machine Squat',
      part: '腿部',
      pattern: '导轨深蹲',
      equipment: '器械',
      cue: '双脚略微站在杠铃正前方半脚掌，顺着垂直导轨直上直下，主攻股四头肌。',
      tempo: '吸气稳核心 · 下蹲 2–3 秒 · 稳起呼气',
      steps: [
        '将史密斯杆调至锁骨略下方高度，上背斜方肌稳扛杠铃，双脚微向前移半脚掌站稳。',
        '旋开挂钩并收紧核心，沿导轨控制下蹲至大腿平行地面，膝盖顺脚尖方向。',
        '全脚掌发力蹬起至接近伸直不锁膝，最后一组旋转手腕稳妥挂钩。'
      ],
      mistake: '双脚站得太靠后导致下蹲卡髋顶腰，或脚跟离开地面。',
      note: '无人保护也能安心冲股四头肌容量；按统一口径记总挂片重或含杆估算重。',
      frameLabels: ['站立起始', '下蹲中段', '底部承重'],
      wgSlug: 'smith-machine-squat',
      alts: ['v-squat', 'squat', 'hack-squat', 'leg-press']
    }),
    move({
      id: 'leg-press',
      name: '倒蹬腿举',
      en: 'Leg Press',
      part: '腿部',
      pattern: '双腿推蹬',
      equipment: '器械',
      cue: '下背全程压贴靠背，卷臀前就停住深度。',
      tempo: '下放 2–3 秒 · 平稳蹬出',
      steps: [
        '坐稳使臀背紧贴靠垫，双脚与肩同宽置于踏板中部。',
        '解开保险后控制屈膝下放，只要下背开始离垫就立即止住深度。',
        '全脚掌发力蹬回，膝盖顶端微屈不超伸锁死。'
      ],
      mistake: '下放过深导致骨盆翻卷顶伤下背，或顶端锁膝。',
      note: '跑步后下背略疲劳、不想背杠铃时，是非常好的主项替代。',
      alts: ['hack-squat', 'squat', 'goblet-squat']
    }),
    move({
      id: 'goblet-squat',
      name: '高脚杯深蹲',
      en: 'Goblet Squat',
      part: '腿部',
      pattern: '双腿蹲',
      equipment: '哑铃',
      cue: '哑铃贴胸竖握，肘尖朝下蹲进两膝之间。',
      tempo: '下蹲 2–3 秒 · 底部停 1 秒 · 站起',
      steps: [
        '双手托住单个哑铃一端紧贴胸前，双脚略宽于肩、脚尖微外展。',
        '保持上身相对直立，屈髋屈膝下蹲，双肘顺势落向大腿内侧。',
        '全脚掌推地站起，夹臀回正。'
      ],
      mistake: '哑铃离胸太远导致驼背前倾，或脚跟翘起。',
      note: '器械被占或想做轻负荷热身时拿一只哑铃就能练。',
      alts: ['hack-squat', 'leg-press', 'squat']
    }),
    move({
      id: 'bulgarian-split-squat',
      name: '保加利亚分腿蹲',
      en: 'Bulgarian Split Squat',
      part: '腿部',
      pattern: '单腿蹲',
      equipment: '哑铃',
      cue: '前脚掌压实、重心落在前腿，后脚只轻搭平衡。',
      tempo: '下沉 2–3 秒 · 前脚稳推回',
      steps: [
        '后脚背轻放训练凳，前脚迈出适中站距并全掌踩稳。',
        '躯干微前倾，控制前腿屈膝屈髋下沉，膝盖对准脚尖。',
        '以前脚掌均匀发力推回，不靠后脚猛蹬。'
      ],
      mistake: '站距太近导致前脚跟离地，或前膝明显内扣。',
      alts: ['split-squat', 'step-down', 'goblet-squat']
    }),
    move({
      id: 'split-squat',
      name: '原地哑铃分腿蹲',
      en: 'Dumbbell Split Squat',
      part: '腿部',
      pattern: '单腿蹲',
      equipment: '哑铃',
      cue: '双脚都在地面，直上直下，比保加利亚更容易稳住脚踝。',
      tempo: '下沉 2 秒 · 轻触地面前起 · 稳推',
      steps: [
        '前后分脚站稳，前脚全掌着地、后脚前掌支撑，双手体侧持铃。',
        '骨盆保持水平，原地垂直下沉至后膝接近地面。',
        '以前腿主导推回站立，完成一侧再换边。'
      ],
      mistake: '身体前后摇晃，或做成大步前冲的弓步。',
      alts: ['bulgarian-split-squat', 'step-down', 'goblet-squat']
    }),
    move({
      id: 'leg-extension',
      name: '坐姿腿屈伸',
      en: 'Leg Extension',
      part: '腿部',
      pattern: '膝伸',
      equipment: '器械',
      cue: '先对齐膝盖与器械转轴，滚垫压在踝关节上方。',
      tempo: '伸膝 1 秒 · 顶端停 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '调好靠背让膝盖侧面对准器械转轴，滚垫位于小腿下端脚踝上方。',
        '坐稳拉住扶手，平稳发力伸直小腿，顶峰略作停顿。',
        '控制速度缓慢回落，不靠惯性甩腿。'
      ],
      mistake: '借惯性猛踢锁膝，或臀部离开坐垫借力。',
      alts: ['step-down', 'goblet-squat', 'leg-press']
    }),
    move({
      id: 'romanian-deadlift',
      name: '杠铃罗马尼亚硬拉',
      en: 'Romanian Deadlift',
      part: '腿部',
      pattern: '髋铰链',
      equipment: '杠铃',
      cue: '膝微屈定角，髋往后推，杠铃全程贴着大腿小腿滑。',
      tempo: '下放 3 秒 · 腘绳肌有拉紧感即停 · 伸髋站起',
      steps: [
        '双手略宽于肩握杠，双脚与髋同宽，膝盖保持约 15° 微屈。',
        '收紧背部，臀部向正后方推，杠铃贴腿下移至膝下到小腿中段。',
        '感到大腿后侧充分拉紧后，发力夹臀伸髋站直。'
      ],
      mistake: '为了追求更低幅度而弓背，或杠铃远离小腿增加腰椎压力。',
      alts: ['roman-chair-back-extension', 'dumbbell-romanian-deadlift', 'single-leg-romanian-deadlift', 'seated-leg-curl']
    }),
    move({
      id: 'dumbbell-romanian-deadlift',
      name: '哑铃罗马尼亚硬拉',
      en: 'Dumbbell Romanian Deadlift',
      part: '腿部',
      pattern: '髋铰链',
      equipment: '哑铃',
      cue: '哑铃紧贴大腿前外侧滑下，脊柱像一块直板。',
      tempo: '屈髋下放 3 秒 · 伸髋推起 1 秒',
      steps: [
        '双手持哑铃置于大腿前侧，肩胛轻收，膝盖微屈锁住角度。',
        '臀部向后折叠，哑铃贴近双腿平稳下移。',
        '大腿后侧拉紧后，踩实脚掌伸髋回到直立。'
      ],
      mistake: '垂肩含胸，或把哑铃晃到身前太远。',
      alts: ['roman-chair-back-extension', 'romanian-deadlift', 'single-leg-romanian-deadlift', 'hip-thrust']
    }),
    move({
      id: 'hip-thrust',
      name: '杠铃臀推',
      en: 'Barbell Hip Thrust',
      part: '腿部',
      pattern: '髋伸',
      equipment: '杠铃',
      cue: '肩胛下缘贴凳、微收下巴、顶峰小腿垂直地面。',
      tempo: '推起 1 秒 · 顶峰停 1 秒 · 下放 2 秒',
      steps: [
        '上背肩胛下缘稳靠训练凳沿，杠铃加护垫置于髋折痕处，双脚踩稳。',
        '保持肋骨微收、目光看向前方，臀部发力向上推髋至躯干与大腿成线。',
        '顶峰停顿一拍，再平稳控制下放。'
      ],
      mistake: '顶端仰头过度反弓下背，或双脚放太近变成大腿前侧发力。',
      alts: ['roman-chair-back-extension', 'dumbbell-hip-thrust', 'glute-bridge', 'romanian-deadlift']
    }),
    move({
      id: 'roman-chair-back-extension',
      name: '45° 罗马椅背伸',
      en: '45° Back Extension',
      part: '腿部',
      pattern: '后链髋伸展',
      equipment: '器械',
      cue: '软垫高度卡在髋折痕下方，夹臀顶髋起身至身体成斜直线即止，绝不过度反弓腰。',
      tempo: '下放 2–3 秒 · 夹臀起身 1 秒 · 顶峰停 1 秒',
      steps: [
        '将挡垫高度调至髂骨前缘下方（不顶肚子），脚踝卡稳后滚垫、脚掌踩实踏板。',
        '双臂抱胸（进阶胸前抱杠铃片或哑铃），以髋部为轴慢控折叠俯身，脊柱保持中立；略微含胸收下巴则更偏臀大肌。',
        '靠臀部与腘绳肌发力把髋部压入软垫，拉起躯干至耳—肩—髋—踝成斜直线后停 1 秒。'
      ],
      mistake: '起身超过直线拼命反弓下腰，或猛甩上身借惯性荡起。',
      note: '对长跑者极友好的后链强化项：不攒大重量硬拉的轴向疲劳，徒手热身或抱 5–20 kg 杠铃片都能练（留空即记自重）。',
      frameLabels: ['斜直顶峰', '屈髋中段', '底端折叠'],
      source: 'custom',
      alts: ['romanian-deadlift', 'hip-thrust', 'seated-leg-curl', 'glute-bridge']
    }),
    move({
      id: 'dumbbell-hip-thrust',
      name: '哑铃臀推',
      en: 'Dumbbell Hip Thrust',
      part: '腿部',
      pattern: '髋伸',
      equipment: '哑铃',
      cue: '双手扶稳髋上哑铃，动作轨迹与杠铃臀推完全一致。',
      tempo: '推起 1 秒 · 顶峰停 1 秒 · 下放 2 秒',
      steps: [
        '上背贴稳训练凳沿，将哑铃稳放髋部折痕处并双手轻扶。',
        '全脚掌压地发力抬髋，顶端臀部收紧略停。',
        '控制速度下放，全程保持骨盆稳定。'
      ],
      mistake: '负重滑动分心，或借下腰后仰继续硬抬。',
      alts: ['hip-thrust', 'glute-bridge', 'dumbbell-romanian-deadlift']
    }),
    move({
      id: 'seated-leg-curl',
      name: '坐姿器械腿弯举',
      en: 'Seated Leg Curl',
      part: '腿部',
      pattern: '屈膝',
      equipment: '器械',
      cue: '压腿垫扣紧大腿，脚跟朝凳底用力勾回并慢放。',
      tempo: '弯举 1 秒 · 停顿 0.5 秒 · 回放 2–3 秒',
      steps: [
        '调好靠背让膝盖对准转轴，大腿上方挡垫压紧固定，脚踝靠稳后滚垫。',
        '大腿后侧发力，将小腿向下向后弯举到底，略作停顿。',
        '控制速度缓慢伸直，回到微屈位置继续下一程。'
      ],
      mistake: '挡垫没压紧导致屁股抬起借力，或放回太快。',
      note: '商业健身房优先推荐；坐姿髋部处于屈曲位，对腘绳肌拉长刺激比俯卧更完整。',
      alts: ['lying-leg-curl', 'romanian-deadlift', 'dumbbell-romanian-deadlift']
    }),
    move({
      id: 'lying-leg-curl',
      name: '俯卧器械腿弯举',
      en: 'Lying Leg Curl',
      part: '腿部',
      pattern: '屈膝',
      equipment: '器械',
      cue: '骨盆和耻骨全程压贴垫面，勾腿时屁股不能翘起来。',
      tempo: '弯举 1 秒 · 停顿 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '俯卧在垫上，膝盖对准器械转轴，滚垫压在跟腱上方。',
        '先轻夹臀把骨盆压贴靠垫，再弯曲双膝把脚跟拉向臀部。',
        '控制速度缓缓下放至腿接近伸直。'
      ],
      mistake: '重量过重导致勾起瞬间臀部离垫、腰椎代偿。',
      alts: ['seated-leg-curl', 'dumbbell-romanian-deadlift', 'glute-bridge']
    }),
    move({
      id: 'glute-bridge',
      name: '仰卧臀桥',
      en: 'Glute Bridge',
      part: '腿部',
      pattern: '髋伸／激活',
      equipment: '自重',
      cue: '脚跟压地、轻收肋骨，下肢日热身激活臀大肌非常高效。',
      tempo: '抬髋 1 秒 · 顶峰停 1–2 秒 · 慢落 2 秒',
      steps: [
        '仰卧屈膝，双脚与髋同宽平放地面，手臂自然放体侧。',
        '轻收核心，脚跟蹬地发力把髋部抬起至肩—髋—膝大致成一条直线。',
        '顶峰夹紧臀部停 1 秒，再缓慢落回地面。'
      ],
      mistake: '顶到太高变成挺腰反弓，大腿后侧抽筋多是脚离臀部太远。',
      alts: ['hip-abduction-machine', 'dumbbell-hip-thrust', 'hip-thrust', 'hip-airplane']
    }),
    move({
      id: 'hip-abduction-machine',
      name: '坐姿髋外展机',
      en: 'Hip Abduction Machine',
      part: '腿部',
      pattern: '髋外展',
      equipment: '器械',
      cue: '臀背稳贴靠垫、双手轻抓扶手，用膝外侧顶垫平稳外展，不靠甩身借力。',
      tempo: '外展 1 秒 · 顶峰停 1 秒 · 慢放 2 秒',
      steps: [
        '调好挡垫起始角度，大腿外侧紧贴软垫，双脚踩稳踏板、坐直靠实椅背（微微前倾更偏臀大肌上束）。',
        '用臀外侧发力将双膝向两侧推开至最大舒适幅度，顶峰停顿 1 秒。',
        '控制速度缓缓收回，配重片轻触前进入下一次。'
      ],
      mistake: '重量过重猛甩借力，或放回时双腿啪地弹撞。',
      note: '长跑臀中肌补量神器：10 km 后程稳住骨盆不掉胯、减少膝盖外侧代偿非常实用。',
      frameLabels: ['合拢起始', '外展中段', '打开顶峰'],
      wgSlug: 'hip-abduction-machine',
      alts: ['banded-lateral-walk', 'hip-airplane', 'side-plank', 'hip-adduction-machine']
    }),
    move({
      id: 'hip-adduction-machine',
      name: '坐姿髋内收机',
      en: 'Hip Adduction Machine',
      part: '腿部',
      pattern: '髋内收',
      equipment: '器械',
      cue: '幅度循序渐进，别一上来撑到最开猛拉腹股沟。',
      tempo: '夹紧 1 秒 · 停顿 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '将挡垫调至舒适微开角度，大腿内侧贴实软垫，腰背贴稳椅背。',
        '大腿内侧发力平滑向内夹拢双膝，顶峰停半秒。',
        '带着张力慢慢向外打开至轻度拉伸，绝不猛弹。'
      ],
      mistake: '起始角度调太宽或用过重配重拉伤内收肌群。',
      note: '补齐大腿内侧薄弱环，还能顺便提升深蹲起立稳度与跑步变向稳定。',
      frameLabels: ['微开起始', '夹拢中段', '合拢顶峰'],
      wgSlug: 'hip-adduction-machine',
      alts: ['hip-abduction-machine', 'bulgarian-split-squat', 'split-squat']
    }),
    move({
      id: 'kettlebell-swing',
      name: '壶铃摇摆',
      en: 'Kettlebell Swing',
      part: '腿部',
      pattern: '爆发力髋铰链',
      equipment: '壶铃',
      cue: '不是靠手臂往前抬，而是靠屈髋后坐 + 夹臀顶髋把壶铃“弹”到胸高。',
      tempo: '爆发顶髋 · 自然下摆 · 脊柱全程笔直',
      steps: [
        '双脚略宽于肩，双手抓 16–20 kg 壶铃置于双脚前方一脚处，沉肩挺背先向胯后引摆。',
        '顺势爆发伸髋夹臀站直，核心绷紧如同平板支撑，壶铃借惯性飘至胸前高度。',
        '壶铃落下至接近胯部时再顺势折髋缓冲，衔接下一次摆动。'
      ],
      mistake: '做成深蹲（膝盖弯太深）或靠肩膀硬甩壶铃、顶峰反弓腰椎。',
      note: '健身房现成 16–20 kg 壶铃极适合后链爆发力与跑步蹬伸；高心肺消耗，建议放后半程收尾或替代下肢 B 辅助项。',
      frameLabels: ['折髋蓄力', '伸髋发力', '胸高悬停'],
      wgSlug: 'kettlebell-swing',
      alts: ['roman-chair-back-extension', 'dumbbell-romanian-deadlift', 'hip-thrust']
    }),

    /* ── 足踝与跑者稳定（腿脚专项） ── */
    move({
      id: 'standing-calf-raise',
      name: '直腿站姿提踵',
      en: 'Standing Calf Raise',
      part: '足踝',
      pattern: '踝跖屈（腓肠肌）',
      equipment: '器械',
      cue: '膝盖保持伸直但不锁死，大脚趾根均匀压实往上顶。',
      tempo: '顶起 1 秒 · 顶峰停 1 秒 · 下放 3 秒',
      steps: [
        '前脚掌踩实台阶或提踵机踏板（也可持哑铃平地练），双脚平行。',
        '重心经过大脚趾根与二趾之间，平稳抬高脚跟到最高点停 1 秒。',
        '用 3 秒慢放脚跟至充分拉伸位，底部停顿半秒再起。'
      ],
      mistake: '利用跟腱弹性上下弹跳，或抬起时脚踝向外翻倒。',
      note: '直腿主要强化腓肠肌与跟腱刚性；无专门提踵机时直接用「腿举机提踵」或单腿持哑铃。',
      alts: ['leg-press-calf-raise', 'single-leg-calf-raise', 'seated-calf-raise', 'tibialis-raise']
    }),
    move({
      id: 'leg-press-calf-raise',
      name: '腿举机提踵',
      en: 'Leg Press Calf Raise',
      part: '足踝',
      pattern: '踝跖屈（腓肠肌）',
      equipment: '器械',
      cue: '坐姿腿举机踏板下沿只踩前脚掌，膝微屈定角不锁死，满行程慢放慢顶。',
      tempo: '顶起 1 秒 · 顶峰停 1 秒 · 慢放 3 秒',
      steps: [
        '坐稳坐姿腿举机，将双脚前脚掌踩在踏板最下缘，确认防滑稳妥后再轻推解锁。',
        '膝关节保持近乎伸直但留轻微余量，仅靠脚踝向远端推蹬伸展脚背。',
        '控制 3 秒慢收脚尖至小腿充分拉伸，再进入下一次。'
      ],
      mistake: '前脚掌踩太少导致打滑，或上下借膝盖屈伸快速弹震。',
      note: '没有专门站姿/坐姿提踵机时最好用的大重量替代方案，腰背贴垫几乎零负担。',
      frameLabels: ['底端拉伸', '发力中段', '跖屈顶峰'],
      wgSlug: 'leg-press-calf-raise',
      alts: ['single-leg-calf-raise', 'standing-calf-raise', 'tibialis-raise']
    }),
    move({
      id: 'seated-calf-raise',
      name: '坐姿比目鱼肌提踵',
      en: 'Seated Calf Raise',
      part: '足踝',
      pattern: '屈膝踝跖屈（比目鱼肌）',
      equipment: '器械',
      cue: '屈膝 90° 专攻比目鱼肌——跑步落地承重最关键的小腿肌。',
      tempo: '抬起 1 秒 · 顶峰停 1 秒 · 慢放 3 秒',
      steps: [
        '无专门坐姿提踵机时，坐训练凳把哑铃/杠铃片放膝盖上方，前脚掌垫低片或踏板。',
        '缓慢下放脚跟感受深层小腿拉伸，避免猛坠。',
        '前脚掌平稳发力顶起至最高位停 1 秒，再控制回落。'
      ],
      mistake: '上下晃动过快、行程缩水，只练了半程。',
      note: '跑步配速 5′45″–6′00″/km 的耐力跑者，比目鱼肌耐力直接关系后程小腿与跟腱疲劳；也可在健身房切腿举机提踵。',
      alts: ['leg-press-calf-raise', 'single-leg-calf-raise', 'standing-calf-raise', 'wall-calf-stretch']
    }),
    move({
      id: 'single-leg-calf-raise',
      name: '单腿站姿提踵',
      en: 'Single-Leg Calf Raise',
      part: '足踝',
      pattern: '单侧踝跖屈与稳定',
      equipment: '自重',
      cue: '单手轻扶稳固立柱，检验左右脚踝和小腿力量是否对称。',
      tempo: '抬起 1 秒 · 顶峰停 1 秒 · 慢放 3 秒',
      steps: [
        '单手轻扶墙面或龙门架，一脚前掌踩稳平地或低台阶，另一脚自然屈膝悬空。',
        '保持脚踝中立不外撇，垂直向上顶起到最大高度并停顿 1 秒。',
        '以 3 秒节奏平稳落回，左右两腿做同样次数。'
      ],
      mistake: '靠另一只腿晃动借力，或脚跟一落地立刻弹起。',
      note: '左右脚后跟或跟腱感受不一致时，单腿提踵能很快摸出弱侧。',
      alts: ['standing-calf-raise', 'seated-calf-raise', 'step-down']
    }),
    move({
      id: 'tibialis-raise',
      name: '靠墙胫骨前肌抬脚尖',
      en: 'Wall Tibialis Raise',
      part: '足踝',
      pattern: '踝背屈（胫骨前肌）',
      equipment: '自重',
      cue: '背靠墙、脚跟向前迈一步，膝盖伸直，拼命把脚尖勾向小腿。',
      tempo: '勾起 1 秒 · 顶峰停 1 秒 · 慢放 2 秒',
      steps: [
        '臀部和上背靠紧墙面，双脚并拢或略分，脚跟踩在墙前约一脚半处。',
        '保持双膝伸直，以脚跟为支点将整个前脚掌和脚尖尽量向上勾起。',
        '顶峰停 1 秒感受小腿前外侧发酸，再缓慢放平不拍地。'
      ],
      mistake: '屁股离墙或弯膝借力，脚跟离墙太近导致难度过低。',
      note: '强化小腿前侧减速缓冲能力，预防跑步胫骨内侧疲劳和脚踝发紧；难度按脚跟离墙距离微调。',
      frames: ['media/tibialis-raise-1.webp', 'media/tibialis-raise-2.webp'],
      frameLabels: ['靠墙预备', '最大背屈勾脚'],
      source: 'custom',
      alts: ['short-foot-arch', 'standing-calf-raise', 'wall-calf-stretch']
    }),
    move({
      id: 'short-foot-arch',
      name: '短足足弓激活与单腿稳',
      en: 'Short Foot & Single-Leg Balance',
      part: '足踝',
      pattern: '足底内在肌／足弓支撑',
      equipment: '自重',
      cue: '脚趾伸直贴地别抓地，把大脚趾根轻柔拉向脚跟，微微撑起内侧足弓。',
      tempo: '建立足弓 · 单腿稳站 20–30 秒 · 换侧',
      steps: [
        '赤脚或穿薄袜站立，感受脚跟、大脚趾根、小脚趾根三点均匀压地。',
        '保持五个脚趾平铺不蜷缩，主动把足弓内侧微微向上“拱起”收短脚掌。',
        '维持足弓张力抬起对侧脚单腿站稳，膝微屈，保持骨盆水平 20–30 秒。'
      ],
      mistake: '用力把脚趾抓成爪子，或整个脚掌向外侧翻起失去大脚趾根支点。',
      note: '跑鞋若曾出现足弓顶压或单脚稳定性偏弱，把这组放进下肢热身或居家空档非常有用。',
      frames: ['media/short-foot-arch-1.webp', 'media/short-foot-arch-2.webp'],
      frameLabels: ['赤脚三点触地', '撑起足弓单腿稳'],
      source: 'custom',
      alts: ['hip-airplane', 'single-leg-romanian-deadlift', 'tibialis-raise']
    }),
    move({
      id: 'step-down',
      name: '台阶离心下蹲',
      en: 'Eccentric Step-Down',
      part: '足踝',
      pattern: '膝踝轨迹控制',
      equipment: '自重',
      cue: '站在低台阶边缘，支撑腿慢放 3 秒让另一侧脚跟轻点地面，膝盖稳对二三脚趾。',
      tempo: '慢放 3 秒 · 轻点地即起 · 全程稳膝',
      steps: [
        '单脚站在 15–20 cm 稳固台阶或杠铃片边缘，手叉腰保持骨盆水平。',
        '支撑腿缓慢屈膝屈踝下放，用悬空侧脚跟轻点地面（不把体重卸下去）。',
        '支撑腿脚掌发力稳稳站直，重复规定次数后换腿。'
      ],
      mistake: '支撑膝明显内扣、骨盆向悬空侧塌陷，或落到底时猛踩地面借反弹。',
      note: '对跑步下坡和长距离后程的膝踝对线控制帮助很大。',
      alts: ['split-squat', 'bulgarian-split-squat', 'single-leg-calf-raise']
    }),
    move({
      id: 'single-leg-romanian-deadlift',
      name: '单腿罗马尼亚硬拉',
      en: 'Single-Leg Romanian Deadlift',
      part: '足踝',
      pattern: '单腿髋铰链与足踝抗旋',
      equipment: '哑铃',
      cue: '支撑脚三点死踩地面，骨盆端平不翻开，可先徒手或轻哑铃。',
      tempo: '屈髋俯身 3 秒 · 稳定站回',
      steps: [
        '单脚站稳、膝盖微屈，对侧手持轻哑铃（或徒手前伸），骨盆摆正。',
        '以支撑髋为轴向后折髋，同时后腿向后伸直与躯干成一线。',
        '感受支撑脚掌抓稳地面与大腿后侧拉紧，再发力伸髋站回。'
      ],
      mistake: '后抬腿一侧骨盆明显向外翻开，或支撑脚踝左右剧烈晃动。',
      alts: ['hip-airplane', 'dumbbell-romanian-deadlift', 'short-foot-arch']
    }),
    move({
      id: 'hip-airplane',
      name: '单腿髋飞机',
      en: 'Hip Airplane',
      part: '足踝',
      pattern: '足弓—踝—髋联动稳定',
      equipment: '自重',
      cue: '手轻扶墙或单杠，在单腿前倾位缓慢旋转骨盆开合，练透脚踝和深层臀中肌。',
      tempo: '慢开 2 秒 · 慢合 2 秒 · 脚掌不离地',
      steps: [
        '单手或双手轻扶支撑物，单腿站稳并屈髋俯身，后腿向后伸平。',
        '保持支撑脚大脚趾根压实，以支撑髋为轴将骨盆缓慢向外打开。',
        '再缓慢向内旋回闭合骨盆，全程控制不急晃。'
      ],
      mistake: '速度太快失去脚掌控制，或用扭腰代替髋关节旋转。',
      alts: ['short-foot-arch', 'single-leg-romanian-deadlift', 'banded-lateral-walk']
    }),
    move({
      id: 'banded-lateral-walk',
      name: '弹力带横向蟹行',
      en: 'Banded Lateral Walk',
      part: '足踝',
      pattern: '臀中肌与步态稳定',
      equipment: '弹力带',
      cue: '弹力带套在脚踝或前脚掌，脚尖始终朝前，小步平移不并脚。',
      tempo: '稳步横移 · 全程保持弹力带张力',
      steps: [
        '迷你弹力带套在脚踝或前脚掌，双脚与髋同宽、微屈髋屈膝呈半蹲位。',
        '保持上身稳定不左右摇摆，脚尖朝前向侧方迈出小步，另一脚控制跟进但保持张力。',
        '左右各走 10–15 步为一组，感受臀外侧发酸。'
      ],
      mistake: '脚尖外撇、迈步过大或用甩肩带动身体横向跳动。',
      alts: ['hip-airplane', 'step-down', 'glute-bridge']
    }),
    move({
      id: 'wall-calf-stretch',
      name: '推墙小腿与跟腱拉伸',
      en: 'Wall Calf Stretch',
      part: '足踝',
      pattern: '小腿与踝背屈柔韧',
      equipment: '自重',
      cue: '后脚跟死压地面，先直膝拉腓肠肌，再微屈后膝拉比目鱼肌和跟腱。',
      tempo: '静态柔和保持 30–40 秒／侧 · 自然呼吸',
      steps: [
        '双手推墙，一脚在前屈膝、后脚伸直向后踩实，双脚脚尖都朝正前方。',
        '重心温和前移，后脚跟紧贴地面保持 20 秒（拉腓肠肌）。',
        '接着把后膝微微弯曲并保持脚跟不离地，再停 20 秒（深入比目鱼肌与跟腱）。'
      ],
      mistake: '后脚尖明显外八字，或脚跟偷偷抬离地面。',
      note: '练完下肢或跑完 10 km 后做 1–2 组，帮跟腱和小腿恢复。',
      alts: ['seated-calf-raise', 'tibialis-raise', 'worlds-greatest-stretch']
    }),

    /* ── 核心与热身 ── */
    move({
      id: 'worlds-greatest-stretch',
      name: '世界最伟大拉伸',
      en: "World's Greatest Stretch",
      part: '核心',
      pattern: '髋踝胸椎动态热身',
      equipment: '自重',
      cue: '一个动作顺带打开屈髋、踝背屈和胸椎旋转，上下肢热身都好用。',
      tempo: '每侧 4–5 次 · 动作连贯不停滞',
      steps: [
        '大步向前弓步，前脚全掌踩实，双手撑在前脚内侧地面，后腿尽量伸直。',
        '同侧手肘下探靠近前脚踝，随后顺势向上打开手臂旋转胸椎，目光随指尖走。',
        '收回手撑地，温和伸直前腿拉伸腘绳肌，换边重复。'
      ],
      mistake: '动作赶时间做得潦草，或转体时前脚外翻离地。',
      alts: ['glute-bridge', 'hip-airplane', 'wall-calf-stretch']
    }),
    move({
      id: 'dead-bug',
      name: '死虫式',
      en: 'Dead Bug',
      part: '核心',
      pattern: '核心抗伸展',
      equipment: '自重',
      cue: '下背全程像贴在垫上一样不悬空，呼气时缓慢伸展对侧手脚。',
      tempo: '伸出 2–3 秒呼气 · 停 0.5 秒 · 收回吸气',
      steps: [
        '仰卧，双臂垂直上举，屈髋屈膝呈 90°，主动把下背轻压贴地。',
        '缓慢吐气，同时将右臂向头顶后方、左腿向前下方伸展至离地几厘米。',
        '保持下背绝不拱起，稳稳收回起始位再换另一侧。'
      ],
      mistake: '腿放太低导致腰椎反弓离开垫面。',
      alts: ['pallof-press', 'side-plank', 'hanging-knee-raise']
    }),
    move({
      id: 'side-plank',
      name: '侧桥',
      en: 'Side Plank',
      part: '核心',
      pattern: '核心抗侧屈与骨盆稳',
      equipment: '自重',
      cue: '肘在肩正下方，耳—肩—髋—踝成直线，避免塌腰。',
      tempo: '静态稳定保持 30–45 秒／侧 · 均匀呼吸',
      steps: [
        '侧卧，下侧小臂撑地且肘位于肩正下方，双脚叠放或前后交错踩稳。',
        '发力抬起骨盆，使身体从侧面和正面看都呈一条直线，夹紧臀部。',
        '平稳呼吸保持目标时间，不塌髋也不屏气，换边。'
      ],
      mistake: '肩膀顶向耳朵耸肩，或髋部向后坐、向下塌。',
      alts: ['pallof-press', 'dead-bug', 'banded-lateral-walk']
    }),
    move({
      id: 'pallof-press',
      name: '绳索帕洛夫抗旋转推',
      en: 'Pallof Press',
      part: '核心',
      pattern: '核心抗旋转',
      equipment: '绳索',
      cue: '滑轮与胸同高，双手向前推直时对抗侧向拉力，躯干纹丝不动。',
      tempo: '推出 1 秒 · 顶峰抗旋停 2 秒 · 收回',
      steps: [
        '侧对龙门架站稳，滑轮调至胸口高度，双手共握把手收于胸前。',
        '微屈膝、收紧腹臀，将双手沿胸前中线笔直向前推直。',
        '顶峰抵抗绳索把身体拉偏的趋势停 2 秒，再稳稳收回，做完换侧。'
      ],
      mistake: '双臂被绳索拉偏中线，或靠转体借力推出。',
      alts: ['dead-bug', 'side-plank', 'hanging-knee-raise']
    }),
    move({
      id: 'hanging-knee-raise',
      name: '悬垂／支撑屈膝举腿',
      en: 'Hanging Knee Raise',
      part: '核心',
      pattern: '屈髋与卷骨盆',
      equipment: '自重',
      cue: '别光抬腿，后半程把骨盆顺势向上卷起，下放慢控不荡秋千。',
      tempo: '卷起 1 秒 · 停顿 0.5 秒 · 慢放 2 秒',
      steps: [
        '稳握单杠悬垂（或用双杠臂托支撑架），先稳住肩胛和躯干消除晃动。',
        '屈膝向上拉起双腿，并在顶峰主动微微卷动骨盆向胸口靠近。',
        '控制速度缓缓下放至腿接近伸直，全程不摆荡。'
      ],
      mistake: '靠甩腰把腿荡上去，只练了髋屈肌没练到腹肌。',
      alts: ['decline-sit-up', 'dead-bug', 'pallof-press', 'side-plank']
    }),
    move({
      id: 'decline-sit-up',
      name: '下斜腹肌板卷腹',
      en: 'Decline Bench Crunch',
      part: '核心',
      pattern: '脊柱屈曲卷腹',
      equipment: '器械',
      cue: '别靠直背硬坐起，想象把肋骨往骨盆方向卷起来，下放留张力不彻底躺塌。',
      tempo: '卷起 1 秒呼气 · 顶峰停 0.5 秒 · 慢放 2–3 秒',
      steps: [
        '双脚稳钩在下斜腹肌板顶部滚垫间，双手轻抱胸前或轻扶耳侧（不抱头硬拉颈椎）。',
        '吐气收腹，先微收下巴再将胸肋向骨盆方向平滑卷起至约 40°–45°。',
        '带着腹肌控制逐节缓慢回放，下背接近板面但不完全松懈即进入下一次。'
      ],
      mistake: '双手抱头猛拽脖子，或全程直背靠髋屈肌上下甩动导致腰酸。',
      note: '进阶可在胸前抱 5–10 kg 杠铃片负重；留空重量即记自重。',
      frameLabels: ['仰卧起始', '卷起中段', '顶峰收缩'],
      wgSlug: 'decline-sit-up',
      alts: ['hanging-knee-raise', 'dead-bug', 'pallof-press', 'side-plank']
    })
  ];

  const moveMap = Object.fromEntries(moves.map(m => [m.id, m]));

  const blocks = [
    { id: 'warmup', code: '01', name: '热身与激活', hint: '不计入正式容量，先把关节和足踝叫醒' },
    { id: 'primary', code: '02', name: '主项复合', hint: '精力最足时先做，保动作质量与可控加重' },
    { id: 'accessory', code: '03', name: '辅助肌群', hint: '补齐容量与单侧稳定，器械被占直接原地换' },
    { id: 'finisher', code: '04', name: '足踝与核心收尾', hint: '照顾长跑小腿足底耐受力与躯干稳定' }
  ];

  const sessions = [
    {
      id: 'lower-a',
      code: 'DAY 01',
      title: '下肢 A',
      subtitle: '蹲推主导 · 膝踝稳定',
      focus: '股四头肌 / 臀腿前链 / 腓肠肌与胫骨前肌',
      shoeNote: '力量日穿 Dropset Pro；大重量蹲推尽量与 10 km 提速跑错开至少 24 小时。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'la-w1', block: 'warmup', moveId: 'worlds-greatest-stretch',
          alts: ['goblet-squat', 'glute-bridge'],
          m45: { sets: 1, reps: '5 次／侧', rest: 30, rir: '热身' },
          m30: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          note: '开髋开踝，顺便带出下蹲底部舒适度。'
        },
        {
          slotId: 'la-w2', block: 'warmup', moveId: 'short-foot-arch',
          alts: ['hip-airplane', 'single-leg-romanian-deadlift'],
          m45: { sets: 2, reps: '30 秒／侧', rest: 30, rir: '激活' },
          m30: { sets: 1, reps: '30 秒／侧', rest: 30, rir: '激活' },
          note: '深蹲前先找回脚掌三点触地和足弓支撑感。'
        },
        {
          slotId: 'la-p1', block: 'primary', moveId: 'squat',
          alts: ['v-squat', 'smith-machine-squat', 'hack-squat', 'leg-press', 'goblet-squat'],
          m45: { sets: 3, reps: '5–8 次', rest: 150, rir: '2' },
          m30: { sets: 3, reps: '5–8 次', rest: 120, rir: '2' },
          note: '正式组前做 2–3 组递增热身；留出约 2 次余量。'
        },
        {
          slotId: 'la-p2', block: 'primary', moveId: 'v-squat',
          alts: ['smith-machine-squat', 'leg-press', 'hack-squat', 'goblet-squat'],
          m45: { sets: 3, reps: '8–12 次', rest: 120, rir: '1–2' },
          m30: { sets: 2, reps: '8–12 次', rest: 90, rir: '1–2' },
          note: '摆臂弧线护膝又省腰；器械被占可直接切史密斯机深蹲或坐姿腿举。'
        },
        {
          slotId: 'la-a1', block: 'accessory', moveId: 'bulgarian-split-squat',
          alts: ['hip-adduction-machine', 'split-squat', 'step-down'],
          m45: { sets: 2, reps: '8–12 次／侧', rest: 90, rir: '2' },
          m30: { sets: 2, reps: '8–10 次／侧', rest: 75, rir: '2' },
          note: '练单腿稳定与左右平衡；想补大腿内侧可直接换坐姿髋内收机。'
        },
        {
          slotId: 'la-a2', block: 'accessory', moveId: 'leg-extension',
          alts: ['hip-adduction-machine', 'step-down', 'goblet-squat'],
          m45: { sets: 2, reps: '12–20 次', rest: 75, rir: '1–2' },
          m30: null,
          note: '孤立补齐股四头肌，慢放控住膝盖。'
        },
        {
          slotId: 'la-f1', block: 'finisher', moveId: 'leg-press-calf-raise',
          alts: ['single-leg-calf-raise', 'standing-calf-raise', 'seated-calf-raise'],
          m45: { sets: 3, reps: '12–20 次', rest: 60, rir: '1–2' },
          m30: { sets: 2, reps: '15–20 次', rest: 45, rir: '1–2' },
          note: '直接用坐姿腿举机踏板下沿提踵；顶峰停 1 秒、慢放 3 秒。'
        },
        {
          slotId: 'la-f2', block: 'finisher', moveId: 'tibialis-raise',
          alts: ['wall-calf-stretch', 'short-foot-arch'],
          m45: { sets: 2, reps: '15–25 次', rest: 45, rir: '2' },
          m30: null,
          note: '补齐小腿前侧拮抗肌，跑量上来时护胫骨与脚踝。'
        }
      ]
    },
    {
      id: 'upper-a',
      code: 'DAY 02',
      title: '上肢 A',
      subtitle: '水平推拉 · 核心抗伸展',
      focus: '胸背水平平衡 / 肩前中后 / 抗伸展核心',
      shoeNote: '跑休日放上肢日很合适，下肢可顺便恢复。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'ua-w1', block: 'warmup', moveId: 'worlds-greatest-stretch',
          alts: ['wall-calf-stretch'],
          m45: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          m30: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          note: '打开胸椎和肩前侧，卧推前再做 2 组轻重量热身。'
        },
        {
          slotId: 'ua-p1', block: 'primary', moveId: 'bench-press',
          alts: ['smith-incline-press', 'dumbbell-bench-press', 'machine-chest-press'],
          m45: { sets: 3, reps: '5–8 次', rest: 150, rir: '2' },
          m30: { sets: 3, reps: '6–8 次', rest: 120, rir: '2' },
          note: '设好安全杆；无人保护时严守 RIR 2，或直接切史密斯机上斜卧推。'
        },
        {
          slotId: 'ua-p2', block: 'primary', moveId: 'plate-seated-row',
          alts: ['seated-row', 'chest-supported-row', 'barbell-row'],
          m45: { sets: 3, reps: '8–12 次', rest: 120, rir: '1–2' },
          m30: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          note: '挂片坐姿胸托划船与卧推成对，护下背又稳住肩胛后缩。'
        },
        {
          slotId: 'ua-a1', block: 'accessory', moveId: 'machine-chest-press',
          alts: ['smith-incline-press', 'parallel-bar-dip', 'incline-dumbbell-press'],
          m45: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          m30: { sets: 2, reps: '8–12 次', rest: 75, rir: '1–2' },
          note: '坐姿推胸机稳控补量，也可直接切史密斯机上斜卧推或双杠臂屈伸。'
        },
        {
          slotId: 'ua-a2', block: 'accessory', moveId: 'seated-row',
          alts: ['plate-seated-row', 'one-arm-dumbbell-row', 'chest-supported-row'],
          m45: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          m30: null,
          note: '用下拉划船二合一机的低位划船补水平拉容量，下背疲劳时切胸托或单臂哑铃划船。'
        },
        {
          slotId: 'ua-a3', block: 'accessory', moveId: 'seated-dumbbell-press',
          alts: ['overhead-press', 'upright-row', 'arnold-press'],
          m45: { sets: 2, reps: '8–12 次', rest: 90, rir: '2' },
          m30: { sets: 2, reps: '8–12 次', rest: 75, rir: '2' },
          note: '小臂垂直、不挺腰代偿。'
        },
        {
          slotId: 'ua-f1', block: 'finisher', moveId: 'face-pull',
          alts: ['reverse-pec-deck', 'rear-delt-fly', 'cable-lateral-raise'],
          m45: { sets: 2, reps: '15–20 次', rest: 60, rir: '1–2' },
          m30: null,
          note: '龙门架双头绳拉向眉心两侧并外旋，平衡推胸体态、护肩袖。'
        },
        {
          slotId: 'ua-f2', block: 'finisher', moveId: 'dead-bug',
          alts: ['decline-sit-up', 'pallof-press', 'side-plank', 'hanging-knee-raise'],
          m45: { sets: 2, reps: '10 次／侧', rest: 45, rir: '稳控' },
          m30: { sets: 2, reps: '8 次／侧', rest: 45, rir: '稳控' },
          note: '下背贴实垫面，配合慢呼气稳住核心。'
        }
      ]
    },
    {
      id: 'lower-b',
      code: 'DAY 03',
      title: '下肢 B',
      subtitle: '后链铰链 · 臀中肌与小腿',
      focus: '腘绳肌 / 臀大肌 / 臀中肌外展 / 单腿小腿耐力',
      shoeNote: '后链日练完腘绳肌和臀腿会有明显酸胀，次日建议安排轻松跑或休息。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'lb-w1', block: 'warmup', moveId: 'glute-bridge',
          alts: ['roman-chair-back-extension', 'worlds-greatest-stretch', 'banded-lateral-walk'],
          m45: { sets: 2, reps: '12 次', rest: 30, rir: '激活' },
          m30: { sets: 1, reps: '12 次', rest: 30, rir: '激活' },
          note: '硬拉前先唤醒臀部伸髋，减少下背抢活。'
        },
        {
          slotId: 'lb-w2', block: 'warmup', moveId: 'hip-airplane',
          alts: ['short-foot-arch', 'single-leg-romanian-deadlift'],
          m45: { sets: 2, reps: '6 次／侧', rest: 30, rir: '激活' },
          m30: { sets: 1, reps: '5 次／侧', rest: 30, rir: '激活' },
          note: '轻扶立柱做，顺手把单脚落地稳定叫醒。'
        },
        {
          slotId: 'lb-p1', block: 'primary', moveId: 'romanian-deadlift',
          alts: ['roman-chair-back-extension', 'kettlebell-swing', 'dumbbell-romanian-deadlift'],
          m45: { sets: 4, reps: '6–10 次', rest: 150, rir: '2' },
          m30: { sets: 3, reps: '6–10 次', rest: 120, rir: '2' },
          note: '杠贴腿走，下放 3 秒保持脊柱中立；下背偏累时可换 45° 罗马椅背伸。'
        },
        {
          slotId: 'lb-p2', block: 'primary', moveId: 'hip-thrust',
          alts: ['roman-chair-back-extension', 'dumbbell-hip-thrust', 'glute-bridge'],
          m45: { sets: 3, reps: '8–12 次', rest: 120, rir: '1–2' },
          m30: { sets: 2, reps: '8–12 次', rest: 90, rir: '1–2' },
          note: '顶峰停 1 秒，不靠反弓腰椎顶高。'
        },
        {
          slotId: 'lb-a1', block: 'accessory', moveId: 'leg-press',
          alts: ['v-squat', 'smith-machine-squat', 'hack-squat', 'goblet-squat'],
          m45: { sets: 3, reps: '10–15 次', rest: 120, rir: '1–2' },
          m30: { sets: 2, reps: '10–12 次', rest: 90, rir: '1–2' },
          note: '坐姿腿举补一点股四头肌频率，下背压力小。'
        },
        {
          slotId: 'lb-a2', block: 'accessory', moveId: 'roman-chair-back-extension',
          alts: ['kettlebell-swing', 'dumbbell-romanian-deadlift', 'glute-bridge'],
          m45: { sets: 3, reps: '12–15 次', rest: 75, rir: '1–2' },
          m30: null,
          note: '45° 罗马椅强化后链（替代无独立腿弯举机）；想加爆发力心肺可切壶铃摇摆。'
        },
        {
          slotId: 'lb-f1', block: 'finisher', moveId: 'single-leg-calf-raise',
          alts: ['leg-press-calf-raise', 'standing-calf-raise', 'seated-calf-raise'],
          m45: { sets: 3, reps: '12–15 次／侧', rest: 60, rir: '1–2' },
          m30: { sets: 2, reps: '12 次／侧', rest: 45, rir: '1–2' },
          note: '无坐姿提踵机时直接用单腿提踵找弱侧，也可切腿举机提踵。'
        },
        {
          slotId: 'lb-f2', block: 'finisher', moveId: 'hip-abduction-machine',
          alts: ['banded-lateral-walk', 'side-plank', 'hip-adduction-machine'],
          m45: { sets: 3, reps: '15–20 次', rest: 60, rir: '1–2' },
          m30: null,
          note: '坐姿髋外展机专练臀中肌，帮 10 km 后程稳住骨盆、护膝。'
        }
      ]
    },
    {
      id: 'upper-b',
      code: 'DAY 04',
      title: '上肢 B',
      subtitle: '垂直拉推 · 抗旋核心',
      focus: '背阔肌垂直拉 / 上胸与肩侧后 / 核心抗旋转',
      shoeNote: '收尾周内第四练；引体状态受体重和疲劳影响大，不强撑变形次数。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'ub-w1', block: 'warmup', moveId: 'worlds-greatest-stretch',
          alts: ['wall-calf-stretch'],
          m45: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          m30: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          note: '活动肩胸后再上单杠。'
        },
        {
          slotId: 'ub-p1', block: 'primary', moveId: 'pull-up',
          alts: ['plate-front-pulldown', 'lat-pulldown', 'plate-seated-row'],
          m45: { sets: 3, reps: '6–10 次', rest: 120, rir: '1–2' },
          m30: { sets: 3, reps: '6–10 次', rest: 90, rir: '1–2' },
          note: '若单组不满 6 次，把本项换挂片分动高位下拉、第三项换挂片坐姿胸托划船。'
        },
        {
          slotId: 'ub-p2', block: 'primary', moveId: 'smith-incline-press',
          alts: ['incline-dumbbell-press', 'machine-chest-press', 'parallel-bar-dip'],
          m45: { sets: 3, reps: '8–12 次', rest: 120, rir: '1–2' },
          m30: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          note: '凳角调 25°–30° 主打上胸，史密斯导轨不受 25 kg 哑铃上限约束。'
        },
        {
          slotId: 'ub-a1', block: 'accessory', moveId: 'plate-front-pulldown',
          alts: ['lat-pulldown', 'plate-seated-row', 'chest-supported-row'],
          m45: { sets: 3, reps: '10–12 次', rest: 90, rir: '1–2' },
          m30: { sets: 2, reps: '10–12 次', rest: 75, rir: '1–2' },
          note: '挂片分动下拉独立记重，也可切二合一机绳索高位下拉。'
        },
        {
          slotId: 'ub-a2', block: 'accessory', moveId: 'seated-dumbbell-press',
          alts: ['overhead-press', 'upright-row', 'arnold-press'],
          m45: { sets: 2, reps: '8–12 次', rest: 90, rir: '2' },
          m30: { sets: 2, reps: '8–12 次', rest: 75, rir: '2' },
          note: '和上肢 A 保持一周两次推肩频率。'
        },
        {
          slotId: 'ub-a3', block: 'accessory', moveId: 'pec-deck',
          alts: ['parallel-bar-dip', 'cable-fly', 'dumbbell-bench-press'],
          m45: { sets: 2, reps: '12–20 次', rest: 75, rir: '1–2' },
          m30: null,
          note: '补齐胸部容量，肘微弯不猛开。'
        },
        {
          slotId: 'ub-f1', block: 'finisher', moveId: 'cable-lateral-raise',
          alts: ['upright-row', 'lateral-raise', 'face-pull'],
          m45: { sets: 2, reps: '12–20 次／侧', rest: 60, rir: '1–2' },
          m30: null,
          note: '时间紧可和面拉交替做超级组。'
        },
        {
          slotId: 'ub-f2', block: 'finisher', moveId: 'pallof-press',
          alts: ['decline-sit-up', 'hanging-knee-raise', 'dead-bug', 'side-plank'],
          m45: { sets: 2, reps: '10 次／侧', rest: 45, rir: '稳控' },
          m30: { sets: 2, reps: '10 次／侧', rest: 45, rir: '稳控' },
          note: '抗旋转核心帮跑步摆臂时稳住骨盆，不浪费步幅。'
        }
      ]
    },
    {
      id: 'foot-ankle',
      code: '专项',
      title: '足踝稳定',
      subtitle: '跑者腿脚微模块 · 居家或跑前可单练',
      focus: '足弓内在肌 / 小腿双肌与跟腱 / 胫骨前肌 / 膝踝对线',
      shoeNote: '不占每周四次主力量配额；穿薄袜或赤脚体验最好，30′档自动缩成 10 分钟跑前精简版。',
      isMicro: true,
      minutes: { m30: 10, m45: 20 },
      slots: [
        {
          slotId: 'fa-w1', block: 'warmup', moveId: 'short-foot-arch',
          alts: ['hip-airplane'],
          m45: { sets: 2, reps: '30 秒／侧', rest: 30, rir: '激活' },
          m30: { sets: 1, reps: '30 秒／侧', rest: 20, rir: '激活' },
          note: '先建立足底三点触地和内侧足弓支撑。'
        },
        {
          slotId: 'fa-w2', block: 'warmup', moveId: 'hip-airplane',
          alts: ['single-leg-romanian-deadlift', 'banded-lateral-walk'],
          m45: { sets: 2, reps: '6 次／侧', rest: 30, rir: '稳控' },
          m30: { sets: 1, reps: '5 次／侧', rest: 20, rir: '稳控' },
          note: '把脚踝控制和髋部旋转串起来。'
        },
        {
          slotId: 'fa-p1', block: 'primary', moveId: 'single-leg-calf-raise',
          alts: ['leg-press-calf-raise', 'standing-calf-raise', 'seated-calf-raise'],
          m45: { sets: 3, reps: '12–15 次／侧', rest: 60, rir: '2' },
          m30: { sets: 2, reps: '12 次／侧', rest: 45, rir: '2' },
          note: '慢下 3 秒练跟腱与小腿离心耐力，留意左右对称性。'
        },
        {
          slotId: 'fa-p2', block: 'primary', moveId: 'seated-calf-raise',
          alts: ['leg-press-calf-raise', 'single-leg-calf-raise', 'standing-calf-raise'],
          m45: { sets: 3, reps: '15–20 次', rest: 60, rir: '1–2' },
          m30: null,
          note: '无坐姿提踵机时把哑铃压在膝盖上做，或直接换腿举机提踵。'
        },
        {
          slotId: 'fa-a1', block: 'accessory', moveId: 'tibialis-raise',
          alts: ['banded-lateral-walk', 'short-foot-arch'],
          m45: { sets: 2, reps: '20 次', rest: 45, rir: '2' },
          m30: { sets: 2, reps: '15 次', rest: 30, rir: '2' },
          note: '背靠墙就能练，给胫骨前肌补齐缓冲能力。'
        },
        {
          slotId: 'fa-a2', block: 'accessory', moveId: 'step-down',
          alts: ['single-leg-romanian-deadlift', 'split-squat'],
          m45: { sets: 2, reps: '10 次／侧', rest: 60, rir: '2' },
          m30: null,
          note: '全程盯住膝盖与二三脚趾对线，不内扣。'
        },
        {
          slotId: 'fa-f1', block: 'finisher', moveId: 'wall-calf-stretch',
          alts: ['worlds-greatest-stretch'],
          m45: { sets: 2, reps: '35 秒／侧', rest: 20, rir: '放松' },
          m30: { sets: 1, reps: '30 秒／侧', rest: 20, rir: '放松' },
          note: '直膝与屈膝各半程，收尾放松小腿与跟腱。'
        }
      ]
    },
    /* ── 方案 C：按部位独立单练（胸 / 背 / 肩 / 二头三头） ── */
    {
      id: 'chest',
      code: '胸部',
      title: '胸部训练',
      subtitle: '中胸平板 · 上胸斜推 · 夹胸孤立',
      focus: '胸大肌中束 / 上胸锁骨部 / 胸肌内收孤立与抗伸展核心',
      shoeNote: '按部位单练：进健身房想练胸直接开练；与肩部训练建议错开至少 24–48 小时。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'ch-w1', block: 'warmup', moveId: 'worlds-greatest-stretch',
          alts: ['wall-calf-stretch'],
          m45: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          m30: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          note: '先打开胸椎与肩前侧，卧推前再做 2–3 组递增热身。'
        },
        {
          slotId: 'ch-p1', block: 'primary', moveId: 'bench-press',
          alts: ['smith-incline-press', 'dumbbell-bench-press', 'machine-chest-press'],
          m45: { sets: 4, reps: '5–8 次', rest: 150, rir: '2' },
          m30: { sets: 3, reps: '6–8 次', rest: 120, rir: '2' },
          note: '胸日核心主项，设好安全杆；每组都做到 8 次且稳控再考虑加片。'
        },
        {
          slotId: 'ch-p2', block: 'primary', moveId: 'smith-incline-press',
          alts: ['incline-dumbbell-press', 'machine-chest-press', 'parallel-bar-dip'],
          m45: { sets: 3, reps: '8–12 次', rest: 120, rir: '1–2' },
          m30: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          note: '靠背调至 25°–30° 低角度上斜，独自冲重量不受 25 kg 哑铃上限约束。'
        },
        {
          slotId: 'ch-a1', block: 'accessory', moveId: 'machine-chest-press',
          alts: ['smith-incline-press', 'parallel-bar-dip', 'dumbbell-bench-press'],
          m45: { sets: 3, reps: '10–12 次', rest: 90, rir: '1–2' },
          m30: { sets: 2, reps: '10–12 次', rest: 75, rir: '1–2' },
          note: '坐姿推胸机稳控补容量，最后 2 次可放心接近力竭。'
        },
        {
          slotId: 'ch-a2', block: 'accessory', moveId: 'pec-deck',
          alts: ['cable-fly', 'parallel-bar-dip', 'dumbbell-bench-press'],
          m45: { sets: 3, reps: '12–15 次', rest: 75, rir: '1–2' },
          m30: { sets: 2, reps: '12–15 次', rest: 60, rir: '1–2' },
          note: '肘微弯定型，感受胸肌中缝挤压，别靠含胸耸肩代偿。'
        },
        {
          slotId: 'ch-a3', block: 'accessory', moveId: 'cable-fly',
          alts: ['parallel-bar-dip', 'pec-deck', 'bench-dip'],
          m45: { sets: 2, reps: '12–15 次', rest: 60, rir: '1–2' },
          m30: null,
          note: '龙门架双滑轮抱合，也可换双杠臂屈伸强化下胸。'
        },
        {
          slotId: 'ch-f1', block: 'finisher', moveId: 'decline-sit-up',
          alts: ['dead-bug', 'pallof-press', 'hanging-knee-raise'],
          m45: { sets: 2, reps: '12–15 次', rest: 45, rir: '稳控' },
          m30: null,
          note: '下斜腹肌板卷腹收尾，留空重量即记自重，进阶可抱小片。'
        }
      ]
    },
    {
      id: 'back',
      code: '背部',
      title: '背部训练',
      subtitle: '垂直拉宽 · 胸托划厚 · 背阔孤立',
      focus: '背阔肌宽度 / 斜方中下与菱形肌厚度 / 下背友好划船组合',
      shoeNote: '默认直接上健身房挂片分动划船与下拉机，低疲劳护腰；也随时可一键切回绳索版。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'bk-w1', block: 'warmup', moveId: 'worlds-greatest-stretch',
          alts: ['wall-calf-stretch'],
          m45: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          m30: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          note: '先活动胸椎与肩胛滑动，正式组前用轻重量下拉热身 2 组。'
        },
        {
          slotId: 'bk-p1', block: 'primary', moveId: 'pull-up',
          alts: ['plate-front-pulldown', 'lat-pulldown', 'plate-seated-row'],
          m45: { sets: 3, reps: '6–10 次', rest: 120, rir: '1–2' },
          m30: { sets: 3, reps: '6–10 次', rest: 90, rir: '1–2' },
          note: '垂直拉主打背宽；若单组不满 6 次，直接点「换动作」切挂片分动高位下拉。'
        },
        {
          slotId: 'bk-p2', block: 'primary', moveId: 'plate-seated-row',
          alts: ['seated-row', 'chest-supported-row', 'barbell-row'],
          m45: { sets: 3, reps: '8–12 次', rest: 120, rir: '1–2' },
          m30: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          note: '胸口压实垫面、对握打中下背 / 横握打上背；建议统一按总或单边挂片重记。'
        },
        {
          slotId: 'bk-a1', block: 'accessory', moveId: 'plate-front-pulldown',
          alts: ['lat-pulldown', 'pull-up', 'plate-seated-row'],
          m45: { sets: 3, reps: '10–12 次', rest: 90, rir: '1–2' },
          m30: { sets: 2, reps: '10–12 次', rest: 75, rir: '1–2' },
          note: '分动弧线下拉左右独立发力；也可一键切回二合一机绳索高位下拉。'
        },
        {
          slotId: 'bk-a2', block: 'accessory', moveId: 'one-arm-dumbbell-row',
          alts: ['seated-row', 'chest-supported-row', 'barbell-row'],
          m45: { sets: 3, reps: '10–12 次／侧', rest: 75, rir: '1–2' },
          m30: { sets: 2, reps: '10–12 次／侧', rest: 60, rir: '1–2' },
          note: '单侧补齐左右背力差，手肘往髋部口袋方向弧线拉。'
        },
        {
          slotId: 'bk-a3', block: 'accessory', moveId: 'straight-arm-pulldown',
          alts: ['face-pull', 'plate-front-pulldown', 'reverse-pec-deck'],
          m45: { sets: 3, reps: '12–15 次', rest: 60, rir: '1–2' },
          m30: null,
          note: '背阔肌孤立收尾，不吃前臂握力，泵感极佳。'
        },
        {
          slotId: 'bk-f1', block: 'finisher', moveId: 'reverse-pec-deck',
          alts: ['face-pull', 'rear-delt-fly', 'decline-sit-up'],
          m45: { sets: 2, reps: '15–20 次', rest: 60, rir: '1–2' },
          m30: null,
          note: '顺手把上背和三角肌后束扫干净；蝴蝶机占用时直接切绳索面拉。'
        }
      ]
    },
    {
      id: 'shoulders',
      code: '肩部',
      title: '肩部训练',
      subtitle: '过头推举 · 宽握提拉 · 面拉护肩',
      focus: '三角肌前中后三束均衡 / 宽握提拉强化中束 / 面拉肩袖外旋',
      shoeNote: '小杠铃提拉务必宽握且只拉到胸口/腋下高度；如果前一天刚大重量练完胸，推肩组数可减 1 组。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'sh-w1', block: 'warmup', moveId: 'worlds-greatest-stretch',
          alts: ['face-pull', 'wall-calf-stretch'],
          m45: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          m30: { sets: 1, reps: '4 次／侧', rest: 30, rir: '热身' },
          note: '推肩前先做轻重量侧平举与肩外旋热身，把肩关节滑液叫醒。'
        },
        {
          slotId: 'sh-p1', block: 'primary', moveId: 'seated-dumbbell-press',
          alts: ['overhead-press', 'arnold-press', 'smith-incline-press'],
          m45: { sets: 4, reps: '6–10 次', rest: 120, rir: '2' },
          m30: { sets: 3, reps: '8–10 次', rest: 105, rir: '2' },
          note: '肩日主项，凳背约 80°；也可用 20 kg 固定直杆切站姿小杠铃推举。'
        },
        {
          slotId: 'sh-p2', block: 'primary', moveId: 'upright-row',
          alts: ['overhead-press', 'arnold-press', 'cable-lateral-raise'],
          m45: { sets: 3, reps: '10–12 次', rest: 90, rir: '1–2' },
          m30: null,
          note: '15–20 kg 固定曲杆/直杆：宽握、手肘领向两侧、拉到胸口/腋下即止不耸肩。'
        },
        {
          slotId: 'sh-a1', block: 'accessory', moveId: 'cable-lateral-raise',
          alts: ['lateral-raise', 'upright-row'],
          m45: { sets: 3, reps: '12–15 次／侧', rest: 60, rir: '1–2' },
          m30: { sets: 3, reps: '12–15 次／侧', rest: 60, rir: '1–2' },
          note: '绳索底端张力足，最适合把肩宽中束拉出来。'
        },
        {
          slotId: 'sh-a2', block: 'accessory', moveId: 'lateral-raise',
          alts: ['cable-lateral-raise', 'upright-row'],
          m45: { sets: 3, reps: '15–20 次', rest: 60, rir: '1–2' },
          m30: { sets: 2, reps: '15–20 次', rest: 45, rir: '1–2' },
          note: '轻重量高次数堆中束代谢压力，抬到齐肩即止不耸肩。'
        },
        {
          slotId: 'sh-a3', block: 'accessory', moveId: 'face-pull',
          alts: ['reverse-pec-deck', 'rear-delt-fly'],
          m45: { sets: 3, reps: '15–20 次', rest: 60, rir: '1–2' },
          m30: { sets: 2, reps: '15–20 次', rest: 60, rir: '1–2' },
          note: '双头绳拉向眉心两侧并外旋，把立体肩后束与肩袖保护一次补齐。'
        },
        {
          slotId: 'sh-f1', block: 'finisher', moveId: 'pallof-press',
          alts: ['decline-sit-up', 'side-plank', 'dead-bug'],
          m45: { sets: 2, reps: '10 次／侧', rest: 45, rir: '稳控' },
          m30: { sets: 2, reps: '10 次／侧', rest: 45, rir: '稳控' },
          note: '抗旋转核心收尾，跑步摆臂更稳。'
        }
      ]
    },
    {
      id: 'arms',
      code: '手臂',
      title: '二头三头',
      subtitle: '牧师凳 × 双杠主项 · 拮抗超级组',
      focus: '肱二头肌长短头与肱肌 / 肱三头肌长头与外侧头 / 上臂围度与线条',
      shoeNote: '二头与三头是天然拮抗肌：时间紧时可以把同序号二头与三头交替做超级组，30 分钟就能打满高质量容量。',
      minutes: { m30: 30, m45: 45 },
      slots: [
        {
          slotId: 'ar-p1', block: 'primary', moveId: 'preacher-curl',
          alts: ['ez-bar-curl', 'bicep-curl', 'cable-curl'],
          m45: { sets: 3, reps: '8–12 次', rest: 90, rir: '1–2' },
          m30: { sets: 3, reps: '8–12 次', rest: 75, rir: '1–2' },
          note: '牧师凳大臂贴垫防借力，底端留约 10° 微弯保护肌腱，慢放 2–3 秒。'
        },
        {
          slotId: 'ar-p2', block: 'primary', moveId: 'parallel-bar-dip',
          alts: ['close-grip-bench-press', 'rope-tricep-pushdown', 'dumbbell-skull-crusher'],
          m45: { sets: 3, reps: '8–12 次', rest: 105, rir: '2' },
          m30: { sets: 3, reps: '8–10 次', rest: 90, rir: '2' },
          note: '双杠直立偏打三头（留空记自重，负重直接填 kg）；肩紧可换窄距卧推或绳索下压。'
        },
        {
          slotId: 'ar-a1', block: 'accessory', moveId: 'incline-dumbbell-curl',
          alts: ['ez-bar-curl', 'bicep-curl', 'cable-curl'],
          m45: { sets: 3, reps: '10–12 次', rest: 75, rir: '1–2' },
          m30: { sets: 2, reps: '10–12 次', rest: 60, rir: '1–2' },
          note: '二头长头拉伸位刺激；和牧师凳一短一长互补，可与下方过顶臂屈伸配超级组。'
        },
        {
          slotId: 'ar-a2', block: 'accessory', moveId: 'overhead-tricep-extension',
          alts: ['dumbbell-skull-crusher', 'parallel-bar-dip', 'rope-tricep-pushdown'],
          m45: { sets: 3, reps: '10–15 次', rest: 75, rir: '1–2' },
          m30: { sets: 2, reps: '10–15 次', rest: 60, rir: '1–2' },
          note: '过顶充分拉长三头长头，对上臂整体粗度收益最高。'
        },
        {
          slotId: 'ar-a3', block: 'accessory', moveId: 'hammer-curl',
          alts: ['preacher-curl', 'cable-curl', 'bicep-curl'],
          m45: { sets: 3, reps: '10–15 次', rest: 60, rir: '1–2' },
          m30: { sets: 2, reps: '12–15 次', rest: 60, rir: '1–2' },
          note: '对握专攻肱肌与前臂，把正面手臂厚度撑出来。'
        },
        {
          slotId: 'ar-a4', block: 'accessory', moveId: 'rope-tricep-pushdown',
          alts: ['parallel-bar-dip', 'bench-dip', 'dumbbell-skull-crusher'],
          m45: { sets: 3, reps: '12–15 次', rest: 60, rir: '1–2' },
          m30: { sets: 2, reps: '12–15 次', rest: 60, rir: '1–2' },
          note: '底端把绳尾向两侧微撕定格 0.5 秒，收尾泵感拉满。'
        },
        {
          slotId: 'ar-f1', block: 'finisher', moveId: 'decline-sit-up',
          alts: ['hanging-knee-raise', 'dead-bug', 'pallof-press'],
          m45: { sets: 2, reps: '12–15 次', rest: 45, rir: '稳控' },
          m30: null,
          note: '下斜腹肌板卷腹收尾，留空重量即记自重。'
        }
      ]
    }
  ];

  const splits = {
    bodypart: {
      id: 'bodypart',
      name: '按部位单练',
      badge: '方案 C',
      desc: '胸 / 背 / 肩 / 二头三头独立菜单 + 双下肢与足踝专项',
      sessionIds: ['chest', 'back', 'shoulders', 'arms', 'lower-a', 'lower-b', 'foot-ankle'],
      weeklyTarget: 4
    },
    'upper-lower': {
      id: 'upper-lower',
      name: '上下肢四练',
      badge: '经典',
      desc: '下肢 A / 上肢 A / 下肢 B / 上肢 B + 足踝专项',
      sessionIds: ['lower-a', 'upper-a', 'lower-b', 'upper-b', 'foot-ankle'],
      weeklyTarget: 4
    }
  };

  const rules = [
    {
      code: '01',
      title: '首项先做递增热身',
      body: '深蹲、卧推、硬拉等主项正式组前做 2–3 组递增热身；热身组不计入正式组，跑步另计。'
    },
    {
      code: '02',
      title: '按 RIR 留出动作余量',
      body: 'RIR 2 代表做完还能规范再做约 2 次。时间紧直接切「30 分钟」档，保住主项质量即可。'
    },
    {
      code: '03',
      title: '每组打满上限再加重',
      body: '同一重量下所有正式组都打勾且实际次数均达到目标次数上限（如 5–8 次则每组 ≥ 8 次），看板才提示「达标 · 可试加片」。'
    }
  ];

  return {
    version: '3.0',
    parts: ['胸部', '背部', '肩部', '二头', '三头', '腿部', '足踝', '核心'],
    splits,
    blocks,
    sessions,
    moves,
    moveMap,
    rules
  };
})();
