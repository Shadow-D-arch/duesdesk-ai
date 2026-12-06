import { useNavigate } from 'react-router-dom';
import { CreateCaseForm } from '../components/create-case/CreateCaseForm.jsx';
import { useCaseStore } from '../context/CaseStoreContext.jsx';

export function CreateCasePage() {
  const { cases, createCase } = useCaseStore();
  const navigate = useNavigate();

  async function handleCreate(validatedInput) {
    const created = await createCase(validatedInput);
    navigate(`/cases/${created.id}`);
  }

  return (
    <main className="page-container" id="main-content">
      <div className="home-hero">
        <div>
          <h1 className="home-hero__title">Create Recovery Case</h1>
          <p className="home-hero__sub">
            Start a new recovery case and upload your documents. Saved in this browser only.
          </p>
        </div>
      </div>

      <CreateCaseForm
        existingCases={cases}
        onSubmit={handleCreate}
        onOpenExisting={(existingId) => navigate(`/cases/${existingId}`)}
        onCancel={() => navigate('/')}
      />
    </main>
  );
}
