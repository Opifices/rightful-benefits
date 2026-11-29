// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SessionPage } from './SessionPage';
import { Ledger } from '../ai/ledger';
import { bundledPack } from '../data/packRepository';
import type { Services } from './services';

const services: Services = { firebase: null, gateway: null, ledger: new Ledger(), loaded: bundledPack(), setPrivateValues: () => {}, setRole: () => {} };

describe('SessionPage without a local model (form path)', () => {
  it('shows why an October payslip does not prove last year\'s income', () => {
    render(<SessionPage services={services} />);
    fireEvent.click(screen.getByText('María: October payslip'));
    expect(screen.getByText('The document covers a different period.')).toBeTruthy();
    expect(screen.getByText('Partial period')).toBeTruthy();
    expect(screen.getByText(/covers October 2026\. This requirement looks at the calendar year 2025/)).toBeTruthy();
  });
});
