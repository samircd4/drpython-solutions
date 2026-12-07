import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import FilesPanel from '@/components/admin/projects/FilesPanel';
import { sellerFileHooks } from '@/hooks/useProjectDetail';

/** Project files. Staff and the assigned seller upload and delete while the project is open; buyers download. */
export default function DeliverablesCard({ project, viewer, locked }) {
    return (
        <Card className="gap-3">
            <CardHeader>
                <CardTitle className="text-sm">Deliverables</CardTitle>
            </CardHeader>
            <CardContent>
                <FilesPanel
                    project={project}
                    locked={locked || viewer === 'client'}
                    hooks={viewer === 'seller' ? sellerFileHooks : undefined}
                />
            </CardContent>
        </Card>
    );
}
