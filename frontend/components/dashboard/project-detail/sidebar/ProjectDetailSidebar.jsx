import ActionsCard from './ActionsCard';
import BillingCard from './BillingCard';
import DeadlineCard from './DeadlineCard';
import DeliverablesCard from './DeliverablesCard';
import { ClientCard, SellerCard } from './PersonCard';
import PortfolioImageCard from './PortfolioImageCard';
import ProgressCard from './ProgressCard';
import ServiceCard from './ServiceCard';

/** The right column of /dashboard/projects/[id]. `viewer` is 'staff' | 'seller' | 'client'. */
export default function ProjectDetailSidebar({ project, viewer, locked, onAddInvoice, onAddProposal, onComplete, onCancel }) {
    return (
        <div className="space-y-4">
            <ActionsCard project={project} viewer={viewer} onComplete={onComplete} onCancel={onCancel} />
            <ProgressCard project={project} />
            <DeadlineCard project={project} />
            <BillingCard project={project} viewer={viewer} onAddInvoice={onAddInvoice} onAddProposal={onAddProposal} />
            <DeliverablesCard project={project} viewer={viewer} locked={locked} />
            {viewer !== 'client' && <PortfolioImageCard project={project} viewer={viewer} locked={locked} />}
            <ServiceCard project={project} viewer={viewer} locked={locked} />
            {viewer !== 'client' && <ClientCard project={project} />}
            {viewer !== 'seller' && <SellerCard project={project} viewer={viewer} />}
        </div>
    );
}
