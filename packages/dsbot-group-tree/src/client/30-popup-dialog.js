// @segment: popup
    // Dialogs for creating a child room and merging ancestry from leaf to root.
    // Keep the close icon consistent with the host's small line icons.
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

    function GroupTreePopup({ popup, onClose }) {
      const [text, setText] = useState("");
      const [result, setResult] = useState(null);
      const [pending, setPending] = useState(false);
      // Merge progress is indexed by mergeOrder; null means not started.
      const [mergeProgress, setMergeProgress] = useState(null);
      const [mergeRunning, setMergeRunning] = useState(false);
      const [mergeDone, setMergeDone] = useState(false);
      const [mergeFail, setMergeFail] = useState("");

      const isMerge = popup.kind === "merge";

      // Require an explicit success receipt with a child room id. HTTP 200 alone
      // is insufficient because business failures use the same transport status.
      const accept = async () => {
        const goal = text.trim();
        if (!goal || pending) return;
        setPending(true);
        setResult(null);
        let navigateTo = null;
        try {
          const res = await fetch("/api/dsbot-group-tree/fork", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ parentRoomId: popup.roomId, prompt: goal }),
          });
          const data = await res.json().catch(() => ({}));
          const placeholder = data.implemented === false;
          const submitted = res.ok && data.ok !== false && !placeholder &&
            typeof data.childRoomId === "string" && !!data.childRoomId;
          if (submitted) {
            // Navigate immediately on success instead of rendering a receipt.
            navigateTo = data.childRoomId;
          } else {
            const reason = data.message
              ? data.message
              : placeholder
                ? "服务端返回 implemented=false" + (data.implemented === false ? "（未实现）" : "")
                : "HTTP " + res.status;
            setResult("提交没成功，目标没送出去：" + reason);
          }
        } catch (err) {
          setResult("提交没成功，目标没送出去：" + err.message);
        } finally {
          setPending(false);
          if (navigateTo) {
            // Do not restore focus to the old room after successful navigation.
            popupTrigger = null;
            closePopup();
            // Let the host's existing pointer handler close the navigation drawer.
            document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
            openRoom(navigateTo);
          }
        }
      };

      const scrim = h("div", {
        className: "bt-tree-sheet-scrim", "data-bt-tree-scrim": "", "aria-hidden": "true", onMouseDown: onClose,
      });

      if (isMerge) {
        const tree = popup.tree || notReady();
        const plan = mergePlan(tree);
        const total = plan.total;
        const progressOf = (i) => {
          if (mergeProgress && mergeProgress[i]) return mergeProgress[i];
          return plan.rows[i].action === "root" ? "终点" : "待开始";
        };
        const startMerge = async () => {
          if (mergeRunning || mergeDone || !plan.writes.length) return;
          setMergeRunning(true);
          setMergeFail("");
          const progress = plan.rows.map((r) => r.action === "root" ? "终点" : "待开始");
          setMergeProgress(progress.slice());
          let n = 0;
          for (const row of plan.writes) {
            n += 1;
            const label = "第 " + n + "/" + total + " 层 · ";
            progress[row.index] = label + "正在汇入";
            setMergeProgress(progress.slice());
            const payload = { childRoomId: row.fromRoomId, parentRoomId: row.toRoomId };
            try {
              const pre = await fetch("/api/dsbot-group-tree/merge", {
                method: "POST", headers: { "content-type": "application/json" },
                body: JSON.stringify({ ...payload, apply: false }),
              });
              const preData = await pre.json().catch(() => ({}));
              if (!pre.ok || preData.ok === false || preData.preview !== true) {
                throw new Error((preData.error && preData.error.message) ||
                                preData.message || ("预检 HTTP " + pre.status));
              }
              const go = await fetch("/api/dsbot-group-tree/merge", {
                method: "POST", headers: { "content-type": "application/json" },
                body: JSON.stringify({ ...payload, apply: true }),
              });
              const goData = await go.json().catch(() => ({}));
              if (!go.ok || goData.ok === false || goData.applied !== true) {
                throw new Error((goData.error && goData.error.message) ||
                                goData.message || ("汇入 HTTP " + go.status));
              }
              progress[row.index] = label + "已核对";
              setMergeProgress(progress.slice());
            } catch (err) {
              progress[row.index] = label + "失败";
              setMergeProgress(progress.slice());
              setMergeFail("第 " + n + " 层汇入失败：" +
                           (err && err.message ? err.message : String(err)));
              setMergeRunning(false);
              return;
            }
          }
          setMergeDone(true);
          setMergeRunning(false);
        };
        return h(
          "div", { className: "bt-tree-sheet-layer", "data-bt-tree-layer": "popup",
                   "data-bt-tree-kind": "merge" },
          scrim,
          h("div", { className: "bt-tree-sheet", "data-bt-tree-sheet": "merge",
                     role: "dialog", "aria-modal": "true", "aria-label": "汇入子群" },
            h("div", { className: "bt-tree-sheet-head" },
              h("h2", { className: "bt-tree-sheet-title" }, "汇入子群"),
              h("span", { className: "bt-tree-sheet-head-gap" }),
              h("button", { type: "button", className: "bt-tree-sheet-close",
                            "aria-label": "关闭汇入子群弹层", onClick: onClose }, closeSvg())),
            h("ol", { className: "bt-tree-sheet-body", "data-bt-tree-steps": "" },
              ...plan.rows.map((row) => h("li", {
                key: row.index, className: "bt-tree-sheet-step",
                "data-bt-tree-step": "", "data-bt-tree-step-index": String(row.index),
                "data-bt-tree-step-action": row.action,
                "data-bt-tree-step-from": row.fromRoomId,
                "data-bt-tree-step-to": row.toRoomId,
              },
                h("span", { className: "bt-tree-sheet-step-copy" }, row.text),
                h("span", { className: "bt-tree-sheet-step-go", "aria-live": "polite" },
                  progressOf(row.index)))),
              mergeFail
                ? h("li", { className: "bt-tree-sheet-step", "data-bt-tree-merge-fail": "",
                            role: "status", "aria-live": "assertive" },
                    h("span", { className: "bt-tree-sheet-step-copy" }, "⚠ " + mergeFail))
                : null),
            h("div", { className: "bt-tree-sheet-foot" },
              h("button", { type: "button", className: "bt-tree-sheet-btn", "data-bt-tree-btn-soft": "", onClick: onClose }, "取消"),
              h("button", { type: "button", className: "bt-tree-sheet-btn bt-tree-sheet-btn-primary",
                            "data-bt-tree-confirm": "",
                            disabled: mergeRunning || mergeDone || !plan.writes.length,
                            onClick: startMerge },
                mergeDone ? "已汇入" : mergeRunning ? "汇入中…" : "开始汇入"))
          )
        );
      }

      return h(
        "div", { className: "bt-tree-sheet-layer", "data-bt-tree-layer": "popup",
                 "data-bt-tree-kind": "fork" },
        scrim,
        h("div", { className: "bt-tree-sheet", role: "dialog", "aria-modal": "true",
                   "aria-label": "切出子群聊" },
          h("div", { className: "bt-tree-sheet-head" },
            h("h2", { className: "bt-tree-sheet-title" }, "切出子群聊"),
            h("span", { className: "bt-tree-sheet-head-gap" }),
            h("button", { type: "button", className: "bt-tree-sheet-close",
                          "aria-label": "关闭切出子群聊弹层", onClick: onClose }, closeSvg())),
          h("div", { className: "bt-tree-sheet-body" },
            h("label", { className: "bt-set-row bt-bs-row" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "从「" + popup.roomName + "」切出子群聊"),
                h("span", { className: "bt-set-hint" }, "先写下这次的目标，它会作为子群的说明。"))),
            h("label", { className: "bt-set-row bt-bs-row bt-bs-stack" },
              h("span", { className: "bt-set-copy" },
                h("span", { className: "bt-bs-label" }, "目标"),
                h("textarea", {
                  id: "bt-tree-goal", className: "bt-bs-input bt-bs-area", value: text, rows: 4,
                  placeholder: "例如：专门查 comfy 崩溃",
                  onChange: (event) => setText(event.target.value),
                }))),
            // Successful forks navigate away; only failures render a result.
            result
              ? h("span", { className: "bt-note bt-danger", role: "status", "aria-live": "polite",
                            "data-bt-tree-result": "fail" }, "⚠ " + result)
              : null),
          h("div", { className: "bt-tree-sheet-foot" },
            h("button", { type: "button", className: "bt-tree-sheet-btn", "data-bt-tree-btn-soft": "", onClick: onClose }, "取消"),
            h("button", { type: "button", className: "bt-tree-sheet-btn bt-tree-sheet-btn-primary",
                          "data-bt-tree-accept": "", disabled: pending, onClick: accept },
              pending ? "提交中…" : "新建子群聊"))
        )
      );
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
