import { describe, it, expect } from 'vitest';
import { validateWorkshopSettingsInput } from '../../codigo-do-sistema/regras-da-oficina/validadores/validador-oficina-e-backup.js';
import { ValidationError } from '../../codigo-do-sistema/regras-da-oficina/erros/erros-do-sistema.js';

describe('Validadores de Dados da Oficina', () => {
  it('validates workshop settings requiring workshopName and trimming optional fields', () => {
    const valid = validateWorkshopSettingsInput({
      workshopName: '  Oficina do Seu José  ',
      phone: '  (11) 98888-0000 ',
      address: ' Rua das Flores, 120  '
    });

    expect(valid).toEqual({
      workshopName: 'Oficina do Seu José',
      phone: '(11) 98888-0000',
      address: 'Rua das Flores, 120'
    });

    expect(() => validateWorkshopSettingsInput({ workshopName: '   ' })).toThrow(ValidationError);
  });
});