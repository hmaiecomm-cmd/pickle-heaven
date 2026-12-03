import { pagePermission } from '@/lib/admin-auth'
import { TEST_CASES, runAllTests, getTestSummary } from '@/server/iot/test-bench'

/**
 * IoT Test Bench API
 * GET  ?view=list    - 列出所有測試
 * POST body={tests}  - 運行指定測試
 */

export async function GET(request: Request) {
  const ctx = await pagePermission('device')
  if (ctx === 'forbidden') return Response.json({ error: '無權限' }, { status: 403 })

  const url = new URL(request.url)
  const view = url.searchParams.get('view') || 'list'

  if (view === 'list') {
    return Response.json({
      tests: TEST_CASES.map((t) => ({
        id: t.id,
        name: t.name,
        category: t.category,
        priority: t.priority,
      })),
      total: TEST_CASES.length,
    })
  }

  if (view === 'summary') {
    const summary = getTestSummary()
    return Response.json(summary)
  }

  return Response.json({ error: 'Unknown view' }, { status: 400 })
}

export async function POST(request: Request) {
  const ctx = await pagePermission('device')
  if (ctx === 'forbidden') return Response.json({ error: '無權限' }, { status: 403 })

  try {
    const body = await request.json()
    const { action } = body

    if (action === 'run-all') {
      const results = await runAllTests()
      const summary = getTestSummary()
      return Response.json({ results, summary })
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 })
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 })
  }
}
