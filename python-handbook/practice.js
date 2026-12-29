// These controls share the same progress store as the handbook.
  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  function clear(el) { el.replaceChildren(); }
  function openGuide() { document.getElementById("train-guide").showModal(); }
  function renderBody(root, topic) {
    clear(root);
    var key = topic.key;

    /* 业务背景 */
    var sec = h("section", "p-section");
    sec.appendChild(h("span", "p-label", "财务业务背景"));
    var ctx = h("div", "p-ctx");
    String(topic.ctx).split(/\n+/).forEach(function (p) { if (p.trim()) ctx.appendChild(h("p", "", p.trim())); });
    sec.appendChild(ctx);
    sec.appendChild(h("p", "p-objective", "任务目标：" + topic.objective));
    root.appendChild(sec);

    /* 字段 + 假设 + 产物 */
    var grid = h("div", "p-grid");
    var fieldsCard = h("div", "p-card");
    fieldsCard.appendChild(h("h4", "", "输入字段说明"));
    var table = h("table", "p-fields");
    var thead = h("thead"), tr = h("tr");
    ["字段", "类型", "含义"].forEach(function (x) { tr.appendChild(h("th", "", x)); });
    thead.appendChild(tr); table.appendChild(thead);
    var tbody = h("tbody");
    topic.fields.forEach(function (f) {
      var r = h("tr");
      var c1 = h("td"); c1.appendChild(h("code", "", f[0])); r.appendChild(c1);
      r.appendChild(h("td", "", f[1]));
      r.appendChild(h("td", "", f[2]));
      tbody.appendChild(r);
    });
    table.appendChild(tbody);
    fieldsCard.appendChild(table);
    grid.appendChild(fieldsCard);

    var side = h("div", "p-card");
    side.appendChild(h("h4", "", "训练假设（非真实业务数据）"));
    side.appendChild(h("p", "p-assume", topic.assumptions.replace(/^训练假设：/, "")));
    var prod = h("p", "p-product");
    prod.innerHTML = "";
    prod.appendChild(document.createTextNode(topic.product || "三步可复现的结果与一份可勾稽的汇总。"));
    side.appendChild(h("h4", "", "预期产物"));
    side.appendChild(prod);
    side.appendChild(h("h4", "", "运行依赖"));
    side.appendChild(h("p", "p-assume", topic.deps || "pandas"));
    grid.appendChild(side);
    root.appendChild(grid);

    /* 数据卡 */
    root.appendChild(buildData(topic));

    /* 步骤 */
    var stepsWrap = h("section", "p-section");
    stepsWrap.appendChild(h("span", "p-label", "分步完成"));
    var steps = h("div", "p-steps");
    topic.steps.forEach(function (st, i) { steps.appendChild(buildStep(topic, st, i)); });
    stepsWrap.appendChild(steps);
    root.appendChild(stepsWrap);

    /* 检查题 */
    root.appendChild(buildQuiz(topic));

    /* 底部操作 */
    var foot = h("div", "p-footer");
    var doneBtn = h("button", "btn btn-primary", "标记本题完成");
    doneBtn.type = "button";
    doneBtn.addEventListener("click", function () {
      var s = stateOf(key); s.c = true; writeState(key, s);
      toast("已标记完成：" + topic.title);
    });
    var resetBtn = h("button", "btn btn-ghost", "重置本题进度");
    resetBtn.type = "button";
    resetBtn.addEventListener("click", function () {
      if (!confirm("只重置当前题的步骤和答案？")) return;
      writeState(key, {s:[false,false,false],q:false,c:false});
      renderBody(root, topic);
      toast("已重置本题进度");
    });
    var pyBtn = h("button", "btn", "下载本题 Python 文件");
    pyBtn.type = "button";
    pyBtn.addEventListener("click", function () { download(topic.pyName, topic.pyText, "text/x-python;charset=utf-8"); toast("已下载 " + topic.pyName); });
    var guideBtn = h("button", "btn btn-ghost", "本地运行说明");
    guideBtn.type = "button";
    guideBtn.addEventListener("click", openGuide);
    foot.appendChild(doneBtn); foot.appendChild(resetBtn); foot.appendChild(pyBtn); foot.appendChild(guideBtn);
    root.appendChild(foot);
    doneBtn.disabled = finished(stateOf(key));
    if (doneBtn.disabled) doneBtn.textContent = "本题已完成";
  }

  function buildData(topic) {
    var card = h("section", "p-section");
    var head = h("div", "p-data-head");
    head.appendChild(h("h4", "", "训练数据（固定种子，可复现）"));
    var meta = h("span", "p-data-meta", topic.rows.length + " 行 × " + topic.columns.length + " 列 · UTF-8-SIG");
    head.appendChild(meta);
    card.appendChild(head);

    var filter = h("input", "p-filter");
    filter.type = "search";
    filter.placeholder = "在预览中筛选，如 0012 / INV / 空值";
    filter.setAttribute("aria-label", "筛选训练数据预览");
    var wrap = h("div", "p-table-wrap");
    card.appendChild(filter);
    card.appendChild(wrap);

    function renderTable() {
      clear(wrap);
      var kw = filter.value.trim().toLowerCase();
      var t = h("table", "p-table");
      var thead = h("thead"), tr = h("tr");
      topic.columns.forEach(function (c) { tr.appendChild(h("th", "", c)); });
      thead.appendChild(tr); t.appendChild(thead);
      var tb = h("tbody");
      var shown = 0;
      topic.rows.forEach(function (row) {
        var text = row.join(" ").toLowerCase();
        if (kw && text.indexOf(kw) === -1) return;
        var r = h("tr");
        row.forEach(function (v) {
          var td = h("td", /^-?\d+(\.\d+)?$/.test(String(v)) ? "num" : "", v === "" ? "（空）" : v);
          r.appendChild(td);
        });
        tb.appendChild(r); shown++;
      });
      if (!shown) {
        var r = h("tr"), td = h("td", "empty-row", "没有匹配的行，试试清空筛选");
        td.colSpan = topic.columns.length; r.appendChild(td); tb.appendChild(r);
      }
      t.appendChild(tb);
      wrap.appendChild(t);
      meta.textContent = topic.rows.length + " 行 × " + topic.columns.length + " 列 · 显示 " + shown + " 行 · UTF-8-SIG";
    }
    renderTable();
    filter.addEventListener("input", renderTable);

    var tools = h("div", "p-data-tools");
    var regen = h("button", "btn", "刷新预览");
    regen.type = "button";
    regen.addEventListener("click", function () {
      renderTable();
      toast("已刷新预览，共 " + topic.rows.length + " 行");
    });
    var restore = h("button", "btn btn-ghost", "恢复初始数据");
    restore.type = "button";
    restore.addEventListener("click", function () {
      filter.value = "";
      renderTable();
      toast("已恢复初始数据视图");
    });
    var csv = h("button", "btn", "下载 CSV 训练数据");
    csv.type = "button";
    csv.addEventListener("click", function () {
      download(topic.csvName, "\ufeff" + topic.csvText, "text/csv;charset=utf-8");
      toast("已下载 " + topic.csvName + "（UTF-8-SIG，Excel 可直接打开）");
    });
    tools.appendChild(regen); tools.appendChild(restore); tools.appendChild(csv);
    card.appendChild(tools);
    card.appendChild(h("p", "p-out-note", "CSV 与 Python 脚本内嵌的数据一致。筛选只影响预览。"));
    return card;
  }

  function codeBlock(code, label, extra) {
    var box = h("div");
    var head = h("div", "p-code-head");
    head.appendChild(h("strong", "", label));
    var btn = h("button", "btn btn-ghost", "复制");
    btn.type = "button";
    btn.addEventListener("click", function () { copyText(code, btn); });
    head.appendChild(btn);
    box.appendChild(head);
    var pre = h("pre", "p-code");
    var c = h("code", "", code);
    pre.appendChild(c);
    box.appendChild(pre);
    if (extra) box.appendChild(extra);
    return box;
  }

  function buildStep(topic, st, i) {
    var key = topic.key;
    var art = h("article", "step");
    var head = h("div", "step-head");
    head.appendChild(h("span", "step-no", String(i + 1)));
    head.appendChild(h("span", "step-title", st.title));
    var lab = h("label", "step-check");
    var cb = h("input");
    cb.type = "checkbox";
    cb.checked = stateOf(key).s[i];
    cb.setAttribute("aria-label", "标记第 " + (i + 1) + " 步完成");
    cb.addEventListener("change", function () {
      var s = stateOf(key); s.s[i] = cb.checked; writeState(key, s);
      if (cb.checked) toast("第 " + (i + 1) + " 步已完成");
    });
    lab.appendChild(cb); lab.appendChild(document.createTextNode("本步完成"));
    head.appendChild(lab);
    art.appendChild(head);

    var body = h("div", "step-body");
    body.appendChild(h("p", "step-goal", "本步目标：" + st.goal));
    body.appendChild(h("p", "step-task", st.task));

    var hints = h("details", "p-details");
    hints.appendChild(h("summary", "", "可折叠提示（先自己想 1 分钟）"));
    var hb = h("div", "p-details-body");
    var ul = h("ul");
    st.hints.forEach(function (x) { ul.appendChild(h("li", "", x)); });
    hb.appendChild(ul); hints.appendChild(hb);
    body.appendChild(hints);

    var cols = h("div", "step-cols");
    var left = h("div");
    left.appendChild(codeBlock(st.starter, "起始代码（补全 TODO）"));
    cols.appendChild(left);
    var right = h("div");
    var ref = h("details", "p-details");
    ref.appendChild(h("summary", "", "参考代码（自己写完再展开）"));
    var rb = h("div", "p-details-body");
    rb.appendChild(codeBlock(st.solution, "参考实现"));
    ref.appendChild(rb);
    right.appendChild(ref);
    cols.appendChild(right);
    body.appendChild(cols);

    body.appendChild(codeBlock(st.expected, "预期输出 · 本机实测"));
    body.appendChild(h("p", "p-out-note", "以上输出由构建时在本机 Python 实际执行参考代码捕获，不是手写示意。"));

    var pit = h("details", "p-details");
    pit.appendChild(h("summary", "", "常见错误与排查"));
    var pb = h("div", "p-details-body");
    var pul = h("ul");
    st.pitfalls.forEach(function (x) { pul.appendChild(h("li", "", x)); });
    pb.appendChild(pul); pit.appendChild(pb);
    body.appendChild(pit);
    art.appendChild(body);
    return art;
  }

  function normalize(v) { return String(v).trim().toLowerCase().replace(/[,\s，]/g, ""); }
  function numeric(v) {
    var s = String(v).replace(/[,，\s]/g, "").replace(/%$/, "");
    if (s === "") return NaN;
    var n = Number(s);
    return isNaN(n) ? NaN : n;
  }

  function buildQuiz(topic) {
    var key = topic.key, q = topic.quiz;
    var box = h("section", "quiz");
    box.appendChild(h("h4", "", "结果检查（离线自动判断）"));
    box.appendChild(h("p", "quiz-q", q.question));

    var row = h("div", "quiz-row");
    var feedback = h("div", "quiz-feedback");
    var answerLine = h("p", "quiz-answer");
    var gotIt = stateOf(key).q;

    function finish(ok) {
      if (!ok) {
        feedback.className = "quiz-feedback bad";
        feedback.textContent = "还不对。先检查：期间是否过滤、是否去重、金额单位与四舍五入口径是否一致。";
        return;
      }
      var s = stateOf(key); s.q = true; writeState(key, s);
      check.disabled = true; check.textContent = "已完成";
      inputs.forEach(function (input) { input.disabled = true; });
      feedback.className = "quiz-feedback ok";
      feedback.textContent = "正确。" + q.explain;
      answerLine.hidden = false;
      answerLine.innerHTML = "";
      answerLine.appendChild(document.createTextNode("参考答案："));
      var code = h("code", "", displayAnswer(q));
      answerLine.appendChild(code);
      if (s.s[0] && s.s[1] && s.s[2] && s.c === false) {
        toast("三步与检查题都完成，已自动标记本题完成");
      }

    }

    var inputs = [];
    if (q.type === "choice") {
      var opts = h("div");
      opts.style.display = "grid"; opts.style.gap = "8px"; opts.style.width = "100%";
      (q.options || []).forEach(function (opt, idx) {
        var lab = h("label", "choice");
        var radio = h("input");
        radio.type = "radio"; radio.name = "quiz-" + key; radio.value = String(idx);
        if (gotIt) radio.disabled = true;
        lab.appendChild(radio);
        lab.appendChild(document.createTextNode(String.fromCharCode(65 + idx) + ". " + opt));
        opts.appendChild(lab); inputs.push(radio);
      });
      row.appendChild(opts);
    } else if (q.type === "bool") {
      ["正确", "错误"].forEach(function (txt, idx) {
        var b = h("button", "btn btn-ghost", txt);
        b.type = "button";
        b.dataset.val = idx === 0 ? "true" : "false";
        if (gotIt) b.disabled = true;
        b.addEventListener("click", function () {
          inputs.forEach(function (x) { x.classList.remove("btn-primary"); delete x.dataset.picked; });
          b.classList.add("btn-primary");
          b.dataset.picked = "1";
        });
        row.appendChild(b); inputs.push(b);
      });
    } else {
      var inp = h("input");
      inp.type = q.type === "number" ? "number" : "text";
      if (q.type === "number") inp.step = "any";
      inp.placeholder = q.type === "number" ? "输入数值" : "输入答案";
      inp.setAttribute("aria-label", "结果检查答案");
      if (gotIt) inp.disabled = true;
      row.appendChild(inp); inputs.push(inp);
    }

    var check = h("button", "btn btn-primary", gotIt ? "已完成" : "检查答案");
    check.type = "button";
    if (gotIt) check.disabled = true;
    row.appendChild(check);
    box.appendChild(row);

    function current() {
      if (q.type === "choice") {
        var picked = inputs.find(function (x) { return x.checked; });
        return picked ? picked.value : null;
      }
      if (q.type === "bool") {
        var b = inputs.find(function (x) { return x.dataset.picked === "1"; });
        return b ? b.dataset.val : null;
      }
      return inputs[0].value;
    }
    check.addEventListener("click", function () {
      var val = current();
      if (val === null || String(val).trim() === "") { toast("先作答，再检查"); return; }
      var ok = false;
      if (q.type === "number") {
        var a = numeric(val), b = Number(q.answer);
        ok = !isNaN(a) && Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 1e-6);
      } else if (q.type === "choice") {
        ok = String(val) === String(q.answer) || normalize((q.options || [])[Number(val)]) === normalize(q.answer);
      } else if (q.type === "bool") {
        ok = String(val) === String(q.answer);
      } else {
        ok = normalize(val) === normalize(q.answer);
      }
      finish(ok);
    });

    box.appendChild(feedback);
    answerLine.hidden = !gotIt;
    if (gotIt) {
      answerLine.appendChild(document.createTextNode("参考答案："));
      answerLine.appendChild(h("code", "", displayAnswer(q)));
      feedback.className = "quiz-feedback ok";
      feedback.textContent = q.explain;
    }
    box.appendChild(answerLine);
    return box;
  }

  function displayAnswer(q) {
    if (q.type === "choice") {
      var idx = Number(q.answer);
      var opt = (q.options || [])[idx];
      return opt !== undefined ? String.fromCharCode(65 + idx) + ". " + opt : String(q.answer);
    }
    if (q.type === "bool") return String(q.answer) === "true" ? "正确" : "错误";
    if (q.type === "number") {
      return String(q.answer);
    }
    return String(q.answer);
  }
