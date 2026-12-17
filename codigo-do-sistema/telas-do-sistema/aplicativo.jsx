import { useCallback, useEffect, useState } from 'react';
import { BotaoDeAcao } from './componentes/BotaoDeAcao.jsx';
import { BarraDeBuscaGlobal } from './componentes/BarraDeBuscaGlobal.jsx';
import {
  IconeChave,
  IconeClientes,
  IconeConfiguracoes,
  IconeEstoque,
  IconeFornecedores,
  IconeInicio,
  IconeServicos
} from './componentes/IconesOficina.jsx';
import { PainelInicial } from './paginas/PainelInicial.jsx';
import { ClientesECarros } from './paginas/ClientesECarros.jsx';
import { EstoqueDePecas } from './paginas/EstoqueDePecas.jsx';
import { Fornecedores } from './paginas/Fornecedores.jsx';
import { ServicosOS } from './paginas/ServicosOS.jsx';
import { BackupEOficina } from './paginas/BackupEOficina.jsx';

const NAVIGATION_ITEMS = [
  { id: 'home', label: 'Início', Icon: IconeInicio },
  { id: 'orders', label: 'Serviços (OS)', Icon: IconeServicos },
  { id: 'customers', label: 'Clientes e Carros', Icon: IconeClientes },
  { id: 'inventory', label: 'Estoque', Icon: IconeEstoque },
  { id: 'suppliers', label: 'Fornecedores', Icon: IconeFornecedores }
];

export function App() {
  const [activeSection, setActiveSection] = useState('home');
  const [customerSelection, setCustomerSelection] = useState(null);
  const [orderAction, setOrderAction] = useState({ orderId: null, openNew: false });
  const [healthState, setHealthState] = useState({ loading: true, ok: false, version: '' });

  useEffect(() => {
    let cancelled = false;

    async function checkSystemHealth() {
      try {
        const response = await fetch('/api/v1/health');
        const payload = await response.json();
        if (!cancelled) {
          setHealthState({
            loading: false,
            ok: response.ok && payload.dbReady === true,
            version: payload.version || ''
          });
        }
      } catch {
        if (!cancelled) {
          setHealthState({ loading: false, ok: false, version: '' });
        }
      }
    }

    checkSystemHealth();
    return () => {
      cancelled = true;
    };
  }, []);

  const clearCustomerSelection = useCallback(() => {
    setCustomerSelection(null);
  }, []);

  const clearOrderAction = useCallback(() => {
    setOrderAction({ orderId: null, openNew: false });
  }, []);

  function openVehicleFromSearch(vehicle) {
    setCustomerSelection({ customerId: vehicle.customerId, vehicleId: vehicle.id });
    setActiveSection('customers');
  }

  function openCustomerFromSearch(customer) {
    setCustomerSelection({ customerId: customer.id, vehicleId: null });
    setActiveSection('customers');
  }

  function openOrderFromSearch(order) {
    setOrderAction({ orderId: order.id, openNew: false });
    setActiveSection('orders');
  }

  function renderActivePage() {
    if (activeSection === 'orders') {
      return (
        <ServicosOS
          initialOrderId={orderAction.orderId}
          openNewOrderOnMount={orderAction.openNew}
          onClearExternalAction={clearOrderAction}
        />
      );
    }

    if (activeSection === 'customers') {
      return (
        <ClientesECarros
          initialSelection={customerSelection}
          onClearSelection={clearCustomerSelection}
        />
      );
    }

    if (activeSection === 'inventory') {
      return <EstoqueDePecas />;
    }

    if (activeSection === 'suppliers') {
      return <Fornecedores />;
    }

    if (activeSection === 'settings') {
      return <BackupEOficina />;
    }

    return (
      <PainelInicial
        healthState={healthState}
        onOpenNewOrder={() => {
          setOrderAction({ orderId: null, openNew: true });
          setActiveSection('orders');
        }}
        onOpenOrder={(orderId) => {
          setOrderAction({ orderId, openNew: false });
          setActiveSection('orders');
        }}
        onOpenCustomers={() => setActiveSection('customers')}
        onOpenInventory={() => setActiveSection('inventory')}
      />
    );
  }

  return (
    <div className="app-layout">
      <aside className="sidebar no-print" aria-label="Menu principal da oficina">
        <div className="sidebar-top">
          <div className="sidebar-brand">
            <div className="sidebar-brand-emblem">
              <IconeChave size={24} />
            </div>
            <div>
              <span className="sidebar-brand-eyebrow">GD-OFICINA</span>
              <h1 className="sidebar-title">Oficina Mecânica</h1>
            </div>
          </div>

          <ul className="nav-list">
            {NAVIGATION_ITEMS.map(({ id, label, Icon }) => (
              <li key={id}>
                <BotaoDeAcao
                  label={label}
                  variant="sidebar"
                  icon={<Icon />}
                  active={activeSection === id}
                  onClick={() => setActiveSection(id)}
                />
              </li>
            ))}
          </ul>
        </div>

        <div className="sidebar-footer">
          <BotaoDeAcao
            label="Dados da Oficina"
            variant="sidebar"
            icon={<IconeConfiguracoes />}
            active={activeSection === 'settings'}
            onClick={() => setActiveSection('settings')}
          />
        </div>
      </aside>

      <main className="main-content">
        <header className="top-search-wrapper no-print">
          <BarraDeBuscaGlobal
            onSelectVehicle={openVehicleFromSearch}
            onSelectCustomer={openCustomerFromSearch}
            onSelectOrder={openOrderFromSearch}
          />
        </header>

        <div className="page-workspace">{renderActivePage()}</div>
      </main>
    </div>
  );
}