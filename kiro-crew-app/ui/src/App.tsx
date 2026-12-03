import { useChatLauncher } from '@kirocrew/app-sdk'
import { Btn, Card, CardTitle, PageHeader, StatCard } from '@kirocrew/app-sdk/ui'

const checks = [
  {
    title: 'Student gate',
    body: 'Verified .edu.in access enforced in backend rules, not only in the login screen.',
  },
  {
    title: 'Hostel scope',
    body: 'Students see their own hostel first and stay inside the intended rollout boundary.',
  },
  {
    title: 'Sale-link integrity',
    body: 'One-time links expire, freeze the amount, resist replay and decrement stock once.',
  },
  {
    title: 'Launch truth',
    body: 'Code merged, rules deployed, hosting deployed and live site verified are separate states.',
  },
]

export default function SwapSocietyOps() {
  const { openChat } = useChatLauncher()

  const draft = (message: string) =>
    openChat({ agent: 'swap-ops-auditor', message, autoSend: false })

  return (
    <>
      <PageHeader
        title="SwapSociety Ops"
        subtitle="Trust, hostel scope, sale-link and launch-readiness audits for a student-only campus marketplace."
      />
      <div className="px-6 pb-8 overflow-y-auto flex-1 min-h-0">
        <div className="grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(150px,1fr))] mb-6">
          <StatCard label="Access" value=".edu.in" accent />
          <StatCard label="Scope" value="Hostel" />
          <StatCard label="Commission" value="0%" />
          <StatCard label="Audit" value="Weekly" />
        </div>

        <div className="grid gap-3.5 grid-cols-[repeat(auto-fit,minmax(220px,1fr))] mb-6">
          {checks.map((check) => (
            <Card key={check.title}>
              <CardTitle>{check.title}</CardTitle>
              <p className="text-sm text-muted">{check.body}</p>
            </Card>
          ))}
        </div>

        <Card>
          <CardTitle>Run an audit</CardTitle>
          <p className="text-sm text-muted">
            Each button opens a draft chat with the SwapSociety Ops Auditor. Add the current
            evidence, then send it yourself.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Btn
              primary
              onClick={() =>
                draft(
                  'Run a full SwapSociety marketplace trust audit. Separate verified facts, risks, unknowns and the smallest safe next fix.',
                )
              }
            >
              Full trust audit
            </Btn>
            <Btn
              onClick={() =>
                draft(
                  'Review SwapSociety offer and one-time sale-link integrity: expiry, frozen amount, replay resistance, pending offers and stock decrement.',
                )
              }
            >
              Sale-link review
            </Btn>
            <Btn
              onClick={() =>
                draft(
                  'Run a SwapSociety launch readiness check. Separate code complete, rules deployed, hosting deployed and live-site verified.',
                )
              }
            >
              Launch readiness
            </Btn>
          </div>
        </Card>
      </div>
    </>
  )
}
