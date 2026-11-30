// @segment: footer
module.exports = {
  apply,
  readState,
  stripSwitchRows,
  syncPills,
  disposePillLayer,
  __DSH_TITLE_PILL_STATE__,
  STATE_KEY,
  // `inject` lists Cordis services required by the client, independently of
  // package.json's dsh.client.inject package declarations.
  inject: ["slots"],
  rankCore,
  tierOf,
  tierOf2,
  readEnabled: rankReadEnabled,
  writeEnabled: rankWriteEnabled,
  ENABLED_KEY: RANK_ENABLED_KEY,
  CHANGE_EVENT: RANK_CHANGE_EVENT,
  seFocusCompute,
  seFocusReadHiddenIds,
  seFocusWriteHiddenIds,
  seFocusHideSection,
  seFocusShowSection,
  seFocusShowAllSections,
  seFocusReadSuppressUnread,
  seFocusWriteSuppressUnread,
  SE_HIDDEN_SECS_KEY,
  SE_SUPPRESS_UNREAD_KEY,
  seFocusFloatReadEnabled,
  seFocusFloatReadRooms,
  seFocusFloatReadHeight,
  seFocusFloatWriteHeight,
  seFocusFloatRestoreAll,
  SE_FOCUS_FLOAT_ENABLED_KEY,
  SE_FOCUS_FLOAT_ROOMS_KEY,
  SE_FOCUS_FLOAT_HEIGHT_KEY,
};

		return module.exports;
	}
});
