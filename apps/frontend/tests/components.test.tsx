import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { Footer } from '../src/components/Footer';

describe('EduSphere Frontend Components', () => {
  it('renders public footer without exposing internal architecture or developer details', () => {
    render(<Footer />);
    expect(screen.getByText(/EduSphere Learning Platform/i)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/Prisma|PostgreSQL|Supabase|FastAPI|Assessment 0/i);
  });
});
