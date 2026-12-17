import { useEffect, useState } from 'react';
import { IconeLupa } from './IconesOficina.jsx';
import { apiRequest, formatCurrencyFromCents } from '../servicos/cliente-api.js';

export function BarraDeBuscaGlobal({ onSelectVehicle, onSelectCustomer, onSelectOrder }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState({ vehicles: [], customers: [], orders: [] });
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({ vehicles: [], customers: [], orders: [] });
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const data = await apiRequest(`/api/v1/search?q=${encodeURIComponent(trimmed)}`);
        if (!cancelled) {
          setResults(data);
        }
      } catch {
        if (!cancelled) {
          setResults({ vehicles: [], customers: [], orders: [] });
        }
      } finally {
        if (!cancelled) {
          setIsSearching(false);
        }
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const hasQuery = query.trim().length > 0;
  const totalFound = results.vehicles.length + results.customers.length + results.orders.length;

  return (
    <div className="global-search">
      <label htmlFor="global-search-input" className="field-label">
        Busca rápida (placa, cliente, apelido, modelo do carro ou número da OS)
      </label>

      <div className="global-search-field">
        <span className="global-search-icon">
          <IconeLupa />
        </span>
        <input
          id="global-search-input"
          data-testid="global-search-input"
          type="search"
          className="text-input text-input--large global-search-input"
          placeholder="Ex.: ABC1234, Palio, Seu Roberto, 42..."
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {hasQuery && (
        <div className="search-results-panel" data-testid="global-search-results">
          {isSearching ? (
            <p className="helper-text">Buscando...</p>
          ) : totalFound === 0 ? (
            <p className="helper-text">Nenhum carro, cliente ou serviço encontrado.</p>
          ) : (
            <>
              {results.vehicles.length > 0 && (
                <div className="search-group">
                  <h4 className="search-group-title">Carros encontrados</h4>
                  {results.vehicles.map((vehicle) => (
                    <button
                      key={vehicle.id}
                      type="button"
                      className="search-result-item"
                      onClick={() => {
                        setQuery('');
                        onSelectVehicle(vehicle);
                      }}
                    >
                      <span className="plate-tag tabular-nums">
                        {vehicle.plateDisplay || 'Placa pendente'}
                      </span>
                      <span>
                        {[vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(' ')} —{' '}
                        {vehicle.ownerName}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.orders.length > 0 && (
                <div className="search-group">
                  <h4 className="search-group-title">Serviços (OS) encontrados</h4>
                  {results.orders.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      className="search-result-item"
                      onClick={() => {
                        setQuery('');
                        onSelectOrder(order);
                      }}
                    >
                      <strong className="tabular-nums">
                        OS #{String(order.orderNumber).padStart(4, '0')} •{' '}
                        {order.plateDisplay || order.model}
                      </strong>
                      <span className="tabular-nums">
                        {order.customerName} • {formatCurrencyFromCents(order.totalCents)}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {results.customers.length > 0 && (
                <div className="search-group">
                  <h4 className="search-group-title">Clientes encontrados</h4>
                  {results.customers.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      className="search-result-item"
                      onClick={() => {
                        setQuery('');
                        onSelectCustomer(customer);
                      }}
                    >
                      <strong>
                        {customer.fullName}
                        {customer.nickname ? ` (${customer.nickname})` : ''}
                      </strong>
                      <span className="tabular-nums">
                        {customer.phone || 'Sem telefone'} • {customer.vehicleCount} carro(s)
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}