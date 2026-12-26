import { createFileRoute } from '@tanstack/react-router'
import { MemberDetailPage } from '@/features/workspaces/presentation/member-detail-page'

export const Route = createFileRoute('/workspace/$workspaceId/member/$memberId')({
  component: function MemberDetailRoute() {
    const { workspaceId, memberId } = Route.useParams()
    return <MemberDetailPage workspaceId={workspaceId} memberId={memberId} />
  },
})
