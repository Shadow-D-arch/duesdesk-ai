import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { PolicyDisclaimer } from '../components/common/PolicyDisclaimer.jsx';
import { CreateCaseForm } from '../components/create-case/CreateCaseForm.jsx';
import { useCaseStore } from '../context/CaseStoreContext.jsx';

export function CreateCasePage() {
  const { createCase } = useCaseStore();
  const navigate = useNavigate();

  async function handleCreate(validatedInput) {
    const created = await createCase(validatedInput);
    navigate(`/cases/${created.id}`);
  }

  return (
    <main className="page-container" id="main-content">
      <div className="home-hero">
        <div>
          <div style={{ marginBottom: 8 }}>
            <Link to="/" className="btn btn--compact">
              <ArrowLeft size={14} aria-hidden="true" />
              <span>Back to Cases</span>
            </Link>
          </div>
          <h1 className="home-hero__title">Create Recovery Case</h1>
          <p className="home-hero__sub">
            Create a recovery case, then upload your documents. Case data is saved in this browser only.
          </p>
        </div>
      </div>

      <PolicyDisclaimer />
      <CreateCaseForm onSubmit={handleCreate} onCancel={() => navigate('/')} />
    </main>
  );
}
