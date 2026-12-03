// @segment: shared-attrs
/* Declare the wave marker before BASE_CSS builds its selector at evaluation
 * time; a late var would produce an [undefined] selector. */
const WAVE_ATTR = "data-se-group-wave";

/* Visible ungrouped head. The rail rank core gives it tierOverride 0 and a
 * null section index, while the wide layout places it first in its container.
 * No data-sec-id prevents section pills and folding from claiming it. */
const SE_UNG_HEAD_ATTR = "data-se-ung-head";

