// @segment: footer
module.exports = {
  apply,
  // Root shell needs the slots service for the settings entry; each child
  // component declares its own inject list in its own module footer.
  inject: ["slots"],
  ADDONS_COMPONENT_KEYS,
  addonsCreateSwitches,
  addonsNormalizeComponents,
};
