import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {powerErrorMessage} from "../sites/_apex/app/assets/permissions.js";
const js=readFileSync(new URL("../sites/_apex/app/assets/permissions.js",import.meta.url),"utf8");
const html=readFileSync(new URL("../sites/_apex/app/index.html",import.meta.url),"utf8");
test("power control uses authoritative status, permission confirmation, accessible toggles",()=>{
 assert.match(html,/id="pm-device"/);
 assert.match(js,/role="switch" aria-labelledby=/);
 assert.match(js,/toggle\("clamshell_enabled"/);
 assert.match(js,/toggle\("battery_cutoff_enabled"/);
 assert.match(js,/kind:"device",key:"battery_cutoff_percent",value/);
 assert.match(js,/d.clamshell_available!==true/);
 assert.match(js,/min="1" max="100"/);
 assert.match(js,/state=reply.state/);
});
test("power diagnostics identify privilege, unknown and failed outcomes",()=>{
 assert.match(powerErrorMessage("clamshell_admin_authorization_required"),/one-time administrator authorization/);
 assert.match(powerErrorMessage("clamshell_command_timeout_state_unknown"),/unknown/);
 assert.match(powerErrorMessage("clamshell_command_failed: exit 1"),/exit 1/);
 assert.match(powerErrorMessage("local_gateway_battery_cutoff: 5%"),/5%/);
 assert.match(powerErrorMessage("local_gateway_unreachable"),/unknown/);
});
