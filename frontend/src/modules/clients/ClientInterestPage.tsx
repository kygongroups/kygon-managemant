import React from 'react';
import { Sparkles } from 'lucide-react';
import { EmptyState, PageHeader } from '@/components/ui';

export const ClientInterestPage: React.FC = () => {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Client Interest"
        subtitle="Track clients who have shown interest in Kygon services."
      />
      <EmptyState
        title="No client interests yet"
        description="Interested clients and inquiries will appear here."
      />
      <div className="hidden">
        <Sparkles />
      </div>
    </div>
  );
};
