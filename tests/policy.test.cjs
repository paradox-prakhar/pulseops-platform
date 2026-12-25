const { allowed } = require("../apps/api/dist/policy.js");
test.each([
  ["OWNER", true, true, true, true, true],
  ["ADMIN", true, true, true, true, true],
  ["DEVELOPER", true, true, false, false, false],
  ["VIEWER", true, false, false, false, false],
  ["INVALID", false, false, false, false, false],
])("%s permission matrix", (role, ...expected) => {
  expect(
    ["read", "edit", "delete", "invite", "audit"].map((action) =>
      allowed(role, action),
    ),
  ).toEqual(expected);
});
