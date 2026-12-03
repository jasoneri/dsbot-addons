// @segment: popup
    // Fork and merge dialogs reuse the host's native memory-layer shell and
    // settings form classes so desktop and mobile match ds-bot exactly.
    function closeSvg() {
      return h("svg", {
        width: 15, height: 15, viewBox: "0 0 20 20", fill: "none",
        stroke: "currentColor", strokeWidth: 1.5, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": "true",
      }, h("path", { d: "M5 5l10 10M15 5L5 15" }));
    }

    // Focus the actual input or action after the native menu finishes closing.
    function focusPopup(kind) {
      const layer = document.querySelector('[data-bt-tree-layer="popup"]');
      const dialog = layer && layer.querySelector('[role="dialog"]');
      if (!dialog) return;
      let target = kind === "merge"
        ? dialog.querySelector('[data-bt-tree-confirm]')
        : dialog.querySelector('#bt-tree-goal');
      if (!target || target.disabled) target = dialog.querySelector('button:not([disabled])');
      if (target) target.focus({ preventScroll: true });
    }

    // Close the dialog, then let the host's own navigation settle the new room.
    function navigateToRoom(roomId) {
      if (!roomId) { closePopup(); return; }
      popupTrigger = null;
      closePopup();
      document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      openRoom(roomId);
    }

    function fetchForkInspect(parentRoomId) {
      return postJson("/api/dsbot-group-tree/fork", { parentRoomId, mode: "inspect" });
    }

    function fetchMergePreview(childRoomId, parentRoomId) {
      return postJson("/api/dsbot-group-tree/merge", {
        childRoomId,
        ...(parentRoomId ? { parentRoomId } : {}),
        apply: false,
      });
    }

    function hintRow(text) {
      return h("div", { className: "bt-set-row" },
        h("span", { className: "bt-set-hint" }, text));
    }

    function errorRow(text) {
      return h("div", { className: "bt-set-row" },
        h("span", { className: "bt-danger bt-set-hint", role: "alert" }, text));
    }

    function checkRow(label, checked, onChange, hint, key) {
      // Native classes stay unstacked with plugin classes (11-26 red line); the
      // checkbox row is targeted by a plugin data attribute instead of bt-gt-check.
      return h("label", { key, className: "bt-set-row bt-bs-row", "data-bt-tree-check": "" },
        h("span", { className: "bt-set-copy" },
          h("span", { className: "bt-bs-label" }, label),
          hint ? h("span", { className: "bt-set-hint" }, hint) : null),
        h("input", { type: "checkbox", checked, onChange }));
    }

    function DialogShell({ label, kind, onClose, children, foot }) {
      return h("div", {
        className: "bt-mem-layer", "data-bt-tree-layer": "popup",
        "data-bt-tree-kind": kind,
      },
        h("div", { className: "bt-scrim bt-mem-scrim", "data-bt-tree-scrim": "",
                   "aria-hidden": "true", onMouseDown: onClose }),
        h("div", { className: "bt-mem", role: "dialog", "aria-modal": "true",
                   "aria-label": label },
          h("div", { className: "bt-mem-head" },
            h("h2", null, label),
            h("span", { className: "bt-mem-head-gap" }),
            h("button", { type: "button", className: "bt-icon-btn",
                          "aria-label": "关闭" + label, onClick: onClose }, closeSvg())),
          h("div", { className: "bt-mem-body" }, children),
          h("div", { className: "bt-mem-foot" }, foot)));
    }

    function ForkDialog({ popup, onClose }) {
      const [name, setName] = useState(() => (popup.roomName || "父群") + " · 分支");
      const nameEdited = useRef(false);
      const [goal, setGoal] = useState("");
      const [inspect, setInspect] = useState({ status: "loading", topics: [] });
      const [pickedTopics, setPickedTopics] = useState([]);
      const [includeSummary, setIncludeSummary] = useState(false);
      const [pending, setPending] = useState(false);
      const [error, setError] = useState("");

      useEffect(() => {
        let cancelled = false;
        setInspect({ status: "loading", topics: [] });
        fetchForkInspect(popup.roomId).then((data) => {
          if (cancelled) return;
          const topics = Array.isArray(data.topics)
            ? data.topics.filter((topic) => typeof topic === "string" && topic)
            : [];
          setInspect({ status: "ready", topics });
          if (!nameEdited.current) {
            const fallback = (popup.roomName || "父群") + " · 分支";
            setName(typeof data.defaultChildName === "string" && data.defaultChildName
              ? data.defaultChildName : fallback);
          }
        }).catch(() => {
          if (!cancelled) setInspect({ status: "failed", topics: [] });
        });
        return () => { cancelled = true; };
      }, [popup.roomId, popup.roomName]);

      const toggleTopic = (topic) => {
        setPickedTopics((prev) => prev.includes(topic)
          ? prev.filter((item) => item !== topic)
          : [...prev, topic]);
      };

      const submit = async () => {
        const prompt = goal.trim();
        if (!prompt || pending) return;
        setPending(true);
        setError("");
        try {
          const data = await postJson("/api/dsbot-group-tree/fork", {
            parentRoomId: popup.roomId,
            prompt,
            ...(name.trim() ? { childName: name.trim() } : {}),
            ...(pickedTopics.length ? { carriedTopics: pickedTopics } : {}),
            ...(includeSummary ? { includeParentSummary: true } : {}),
          });
          if (typeof data.childRoomId !== "string" || !data.childRoomId) {
            throw new Error("服务端没有返回子群 id");
          }
          navigateToRoom(data.childRoomId);
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setPending(false);
        }
      };

      return h(DialogShell, {
        label: "切出子群", kind: "fork", onClose,
        foot: h("div", { className: "bt-gt-foot-actions" },
          h("button", { type: "button", className: "bt-soft", onClick: onClose }, "取消"),
          h("button", { type: "button", className: "bt-send", "data-bt-tree-accept": "",
                        disabled: pending || !goal.trim(), onClick: submit },
            pending ? "提交中…" : "新建子群")),
      },
        h("section", { className: "bt-set-section" },
          h("h3", null, "子群信息"),
          h("div", { className: "bt-set-card" },
            h("label", { className: "bt-set-row bt-bs-row" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "子群名称")),
              h("input", {
                className: "bt-bs-input", value: name, maxLength: 60,
                placeholder: "子群名称",
                onChange: (event) => {
                  nameEdited.current = true;
                  setName(event.target.value);
                },
              })),
            h("label", { className: "bt-set-row bt-bs-row bt-bs-stack" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "本次目标")),
              h("textarea", {
                id: "bt-tree-goal", className: "bt-bs-input bt-bs-area",
                value: goal, rows: 4, placeholder: "例如：专门查 comfy 崩溃",
                onChange: (event) => setGoal(event.target.value),
              })),
            inspect.status === "loading" ? hintRow("正在读取父群记忆主题…") : null,
            inspect.status === "failed" ? hintRow("父群信息读取失败，可直接填写名称和目标") : null,
            ...inspect.topics.map((topic) => checkRow(
              topic,
              pickedTopics.includes(topic),
              () => toggleTopic(topic),
              undefined,
              topic,
            )),
            checkRow("附带父群近期摘要", includeSummary,
              () => setIncludeSummary((value) => !value),
              "勾选后会用当前模型总结父群近期进展写入子群背景"),
            error ? errorRow(error) : null)));
    }

    function MergeDialog({ popup, onClose }) {
      const [preview, setPreview] = useState(null);
      const [previewStatus, setPreviewStatus] = useState("loading");
      const [summary, setSummary] = useState("");
      const [selected, setSelected] = useState([]);
      const [postToParent, setPostToParent] = useState(false);
      const [pending, setPending] = useState(false);
      const [error, setError] = useState("");
      const [done, setDone] = useState(null);
      const [archiveArmed, setArchiveArmed] = useState(false);

      const applyPreview = (data) => {
        setPreview(data);
        setPreviewStatus("ready");
        setSummary(typeof data.draftSummary === "string" ? data.draftSummary : "");
        const memories = Array.isArray(data.newMemories) ? data.newMemories : [];
        setSelected(memories.map((item) => item.normalized));
      };

      useEffect(() => {
        let cancelled = false;
        setPreviewStatus("loading");
        fetchMergePreview(popup.roomId, popup.parentRoomId).then((data) => {
          if (!cancelled) applyPreview(data);
        }).catch((err) => {
          if (cancelled) return;
          setPreviewStatus("failed");
          setError(err && err.message ? err.message : String(err));
        });
        return () => { cancelled = true; };
      }, [popup.roomId, popup.parentRoomId]);

      const redraft = async () => {
        if (previewStatus === "loading" || pending) return;
        setPreviewStatus("loading");
        setError("");
        try {
          applyPreview(await fetchMergePreview(popup.roomId, popup.parentRoomId));
        } catch (err) {
          setPreviewStatus("failed");
          setError(err && err.message ? err.message : String(err));
        }
      };

      const toggleMemory = (key) => {
        setSelected((prev) => prev.includes(key)
          ? prev.filter((item) => item !== key)
          : [...prev, key]);
      };

      const parentRoomId = (preview && preview.parentRoomId) || popup.parentRoomId || "";
      const parentName = (preview && preview.parentName) || popup.parentName || "父群";
      const childName = (preview && preview.childName) || popup.roomName || "子群";
      const memories = preview && Array.isArray(preview.newMemories) ? preview.newMemories : [];
      const skipped = preview && preview.skippedCounts ? preview.skippedCounts : null;
      const draftHint = previewStatus === "loading" ? "正在整理子群结论…"
        : preview && preview.draftStatus === "unavailable" ? "模型不可用，可手动填写结论简报"
        : preview && preview.draftStatus === "empty" ? "子群没有可总结的消息，可手动填写"
        : preview && preview.draftStatus === "ok" ? "已由模型起草，可直接修改" : "";

      const submit = async () => {
        if (pending || done) return;
        const text = summary.trim();
        const picked = memories
          .filter((item) => selected.includes(item.normalized))
          .map((item) => item.text);
        if (!text && picked.length === 0) {
          setError("请填写结论简报或勾选至少一条新增记忆");
          return;
        }
        setPending(true);
        setError("");
        try {
          const data = await postJson("/api/dsbot-group-tree/merge", {
            childRoomId: popup.roomId,
            ...(parentRoomId ? { parentRoomId } : {}),
            summary: text,
            selectedMemories: picked,
            postToParent,
            apply: true,
          });
          if (data.applied !== true) throw new Error(data.message || "汇回没有完成");
          setDone(data);
          refreshLineagePanel();
        } catch (err) {
          setError(err && err.message ? err.message : String(err));
        } finally {
          setPending(false);
        }
      };

      const archive = async () => {
        if (pending) return;
        if (!archiveArmed) { setArchiveArmed(true); return; }
        setPending(true);
        setError("");
        try {
          await postJson("/api/dsbot-group-tree/merge", {
            childRoomId: popup.roomId,
            action: "archive-child",
          });
          refreshLineagePanel();
          navigateToRoom(parentRoomId);
        } catch (err) {
          setArchiveArmed(false);
          setError(err && err.message ? err.message : String(err));
        } finally {
          setPending(false);
        }
      };

      if (done) {
        return h(DialogShell, {
          label: "汇回父群", kind: "merge", onClose,
          foot: h("div", { className: "bt-gt-foot-actions" },
            h("button", { type: "button", className: "bt-soft bt-danger",
                          disabled: pending, onClick: archive },
              archiveArmed ? "再点一次确认归档" : "归档删掉此子群"),
            h("button", { type: "button", className: "bt-soft", onClick: onClose }, "留在这里"),
            h("button", { type: "button", className: "bt-send",
                          onClick: () => navigateToRoom(parentRoomId) }, "跳回父群")),
        },
          h("section", { className: "bt-set-section" },
            h("h3", null, "汇回完成"),
            h("div", { className: "bt-set-card" },
              h("div", { className: "bt-set-row" },
                h("span", { className: "bt-set-copy" },
                  h("span", { className: "bt-bs-label" },
                    "已写入 " + (done.writeCount || 0) + " 条记忆"),
                  h("span", { className: "bt-set-hint" },
                    done.postedToParent
                      ? "结论简报已发进父群会话并唤醒父群"
                      : "结论简报已静默沉淀到父群记忆目录"))),
              h("div", { className: "bt-set-row" },
                h("span", { className: "bt-set-copy" },
                  h("span", { className: "bt-set-hint" },
                    "交接文件：" + (done.handoffFile || "（未生成）")))),
              error ? errorRow(error) : null)));
      }

      return h(DialogShell, {
        label: "汇回父群", kind: "merge", onClose,
        foot: h("div", { className: "bt-gt-foot-actions" },
          h("button", { type: "button", className: "bt-soft", onClick: onClose }, "取消"),
          h("button", { type: "button", className: "bt-send", "data-bt-tree-confirm": "",
                        title: "汇回父群：" + childName,
                        "aria-label": "汇回父群：" + childName,
                        disabled: pending || previewStatus !== "ready", onClick: submit },
            pending ? "汇回中…" : "汇回父群")),
      },
        h("section", { className: "bt-set-section" },
          h("h3", null, "汇回目标"),
          h("div", { className: "bt-set-card" },
            h("div", { className: "bt-set-row" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" },
                  "将「" + childName + "」的结论汇回父群「" + parentName + "」"))),
            preview && preview.status === "merged" && preview.mergedAt
              ? hintRow("此前已汇回：" + preview.mergedAt)
              : null,
            previewStatus === "loading" ? hintRow("正在整理子群结论与新增记忆…") : null,
            previewStatus === "failed" ? errorRow(error) : null,
            h("label", { className: "bt-set-row bt-bs-row bt-bs-stack" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "结论简报"),
                draftHint ? h("span", { className: "bt-set-hint" }, draftHint) : null),
              h("textarea", {
                className: "bt-bs-input bt-bs-area", value: summary, rows: 8,
                placeholder: "写下这次分支的结论、产出和遗留项",
                onChange: (event) => setSummary(event.target.value),
              })),
            h("div", { className: "bt-set-row" },
              h("button", { type: "button", className: "bt-soft bt-soft-sm",
                            disabled: pending || previewStatus === "loading",
                            onClick: redraft }, "重新起草")),
            checkRow("同时发进父群会话并唤醒父群继续讨论", postToParent,
              () => setPostToParent((value) => !value)),
            error && previewStatus !== "failed" ? errorRow(error) : null)),
        h("section", { className: "bt-set-section" },
          h("h3", null, "子群净新增记忆"),
          h("div", { className: "bt-set-card" },
            skipped
              ? hintRow("已跳过继承 " + skipped.inherited + " 条、父群已有 " +
                        skipped.existing + " 条")
              : null,
            memories.length === 0
              ? hintRow("本次无新增记忆，仅汇回结论简报")
              : memories.map((item) => checkRow(
                  item.text,
                  selected.includes(item.normalized),
                  () => toggleMemory(item.normalized),
                  item.file ? "来源：" + item.file : "",
                  item.normalized,
                )))));
    }

    function GroupTreePopup({ popup, onClose }) {
      return popup.kind === "merge"
        ? h(MergeDialog, { popup, onClose })
        : h(ForkDialog, { popup, onClose });
    }

    function GroupTreeRoot() {
      const state = useTreeState();
      return ReactDOM.createPortal(
        h(React.Fragment, null,
          state.popup
            ? h(GroupTreePopup, { popup: state.popup, onClose: closePopup })
            : null),
        document.body
      );
    }
