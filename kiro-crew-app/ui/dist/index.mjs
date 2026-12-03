import { jsxs as t, Fragment as o, jsx as e } from "react/jsx-runtime";
import { useChatLauncher as c } from "@kirocrew/app-sdk";
import { PageHeader as u, StatCard as i, Card as r, CardTitle as s, Btn as l } from "@kirocrew/app-sdk/ui";
const p = [
  {
    title: "Student gate",
    body: "Verified .edu.in access enforced in backend rules, not only in the login screen."
  },
  {
    title: "Hostel scope",
    body: "Students see their own hostel first and stay inside the intended rollout boundary."
  },
  {
    title: "Sale-link integrity",
    body: "One-time links expire, freeze the amount, resist replay and decrement stock once."
  },
  {
    title: "Launch truth",
    body: "Code merged, rules deployed, hosting deployed and live site verified are separate states."
  }
];
function y() {
  const { openChat: d } = c(), n = (a) => d({ agent: "swap-ops-auditor", message: a, autoSend: !1 });
  return /* @__PURE__ */ t(o, { children: [
    /* @__PURE__ */ e(
      u,
      {
        title: "SwapSociety Ops",
        subtitle: "Trust, hostel scope, sale-link and launch-readiness audits for a student-only campus marketplace."
      }
    ),
    /* @__PURE__ */ t("div", { className: "px-6 pb-8 overflow-y-auto flex-1 min-h-0", children: [
      /* @__PURE__ */ t("div", { className: "grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6", children: [
        /* @__PURE__ */ e(i, { label: "Access", value: ".edu.in", accent: !0 }),
        /* @__PURE__ */ e(i, { label: "Scope", value: "Hostel" }),
        /* @__PURE__ */ e(i, { label: "Commission", value: "0%" }),
        /* @__PURE__ */ e(i, { label: "Audit", value: "Weekly" })
      ] }),
      /* @__PURE__ */ e("div", { className: "grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(220px,1fr))] mb-6", children: p.map((a) => /* @__PURE__ */ t(r, { children: [
        /* @__PURE__ */ e(s, { children: a.title }),
        /* @__PURE__ */ e("p", { className: "text-sm text-muted", children: a.body })
      ] }, a.title)) }),
      /* @__PURE__ */ t(r, { children: [
        /* @__PURE__ */ e(s, { children: "Run an audit" }),
        /* @__PURE__ */ e("p", { className: "text-sm text-muted", children: "Each button opens a draft chat with the SwapSociety Ops Auditor. Add the current evidence, then send it yourself." }),
        /* @__PURE__ */ t("div", { className: "mt-4 flex flex-wrap gap-2", children: [
          /* @__PURE__ */ e(
            l,
            {
              primary: !0,
              onClick: () => n(
                "Run a full SwapSociety marketplace trust audit. Separate verified facts, risks, unknowns and the smallest safe next fix."
              ),
              children: "Full trust audit"
            }
          ),
          /* @__PURE__ */ e(
            l,
            {
              onClick: () => n(
                "Review SwapSociety offer and one-time sale-link integrity: expiry, frozen amount, replay resistance, pending offers and stock decrement."
              ),
              children: "Sale-link review"
            }
          ),
          /* @__PURE__ */ e(
            l,
            {
              onClick: () => n(
                "Run a SwapSociety launch readiness check. Separate code complete, rules deployed, hosting deployed and live-site verified."
              ),
              children: "Launch readiness"
            }
          )
        ] })
      ] })
    ] })
  ] });
}
export {
  y as default
};
