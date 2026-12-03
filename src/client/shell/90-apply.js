// @segment: apply
/* Root lifecycle.
 *
 * Order matters for a flash-free first frame: the switch state comes from
 * localStorage synchronously, the enabled components mount before the page
 * paints, and only then does the server reconcile arrive. A component whose
 * services are missing waits in its own fibre instead of blocking the others.
 */
function apply(ctx) {
  var components = addonsReadLocal();
  addonsSetSwitchState({ components: components });

  var switches = addonsEnsureSwitches(ctx);
  switches.setEnabled(components, addonsSwitchState.hostActive);

  addonsAcquireStyles();
  addonsRegisterSettings(ctx);
  addonsLoadFromServer(switches);
  var closeEvents = addonsSubscribeEvents(switches);
  if (ctx && typeof ctx.effect === "function") {
    ctx.effect(function () {
      return closeEvents;
    });
  }

  return function dispose() {
    try {
      closeEvents();
    } catch (e) {
      // The stream may already be closed by the effect disposer.
    }
    if (addonsSwitches === switches) addonsSwitches = null;
    try {
      switches.disposeAll();
    } catch (e) {
      // Component disposal is best-effort during host teardown.
    }
    addonsReleaseStyles();
  };
}
