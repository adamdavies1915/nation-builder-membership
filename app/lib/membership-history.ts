export interface MembershipRecord {
  attributes: {
    status: string
    started_at?: string | null
    expires_on?: string | null
    membership_type_id?: string | number | null
    name?: string | null
  }
}

export function earliestMembershipStart(records: MembershipRecord[]): string | null {
  const starts = records.map(record => record.attributes.started_at)
    .filter((value): value is string => Boolean(value && Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now()))
  starts.sort((a, b) => Date.parse(a) - Date.parse(b))
  return starts[0] || null
}

export async function loadMembershipHistory(signupId: string, token: string): Promise<MembershipRecord[]> {
  const records: MembershipRecord[] = []
  // NationBuilder always provides a next link; empty data marks the final page.
  // Construct URLs ourselves so authorization never follows an untrusted next URL.
  for (let page = 1; page <= 100; page++) {
    const url = new URL("https://bikeeasy.nationbuilder.com/api/v2/memberships")
    url.searchParams.set("filter[signup_id]", signupId)
    url.searchParams.set("page[size]", "100")
    url.searchParams.set("page[number]", String(page))
    const response = await fetch(url, {
      headers: { Accept: "application/json", Authorization: `Bearer ${token}` },
      cache: "no-store", signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`Membership history API error: ${response.status}`)
    const body = await response.json()
    if (!Array.isArray(body.data)) throw new Error("Invalid membership history response")
    if (body.data.length === 0) return records
    records.push(...body.data)
    if (typeof body.meta?.total_pages === "number" && page >= body.meta.total_pages) return records
  }
  throw new Error("Membership history exceeded pagination limit")
}
