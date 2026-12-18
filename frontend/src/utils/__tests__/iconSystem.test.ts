import React from 'react';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Settings } from 'lucide-react';
import {
  AppIcon,
  NavIcon,
  type WorkflowNavTab,
} from '../../components/Common/AppIcon';
import {
  ICON_STROKE_WIDTH,
  getAppIconProps,
  resolveNavIconVariant,
} from '../../components/Common/iconHelpers';

describe('Unified Icon System (US-T07)', () => {
  it('enforces strokeWidth 1.75 by default and outline variant in getAppIconProps', () => {
    const props = getAppIconProps({ size: 16 });
    expect(ICON_STROKE_WIDTH).toBe(1.75);
    expect(props.strokeWidth).toBe(1.75);
    expect(props.fill).toBe('none');
    expect(props['data-icon-variant']).toBe('outline');
    expect(props['aria-hidden']).toBe(true);
  });

  it('removes aria-hidden when an explicit aria-label is provided', () => {
    const props = getAppIconProps({ 'aria-label': 'Settings' });
    expect(props['aria-label']).toBe('Settings');
    expect(props['aria-hidden']).toBeUndefined();
  });

  it('renders AppIcon with stroke-width="1.75" and outline variant', () => {
    const html = renderToStaticMarkup(React.createElement(AppIcon, { icon: Settings, size: 16 }));
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain('fill="none"');
    expect(html).toContain('data-icon-variant="outline"');
  });

  it('resolves filled variant exclusively for active navigation tab', () => {
    expect(resolveNavIconVariant(true)).toBe('filled');
    expect(resolveNavIconVariant(false)).toBe('outline');
  });

  const tabs: WorkflowNavTab[] = ['editor', 'ats', 'preview', 'tracker'];

  it.each(tabs)('renders inactive NavIcon (%s) as outline with stroke-width 1.75', (tab) => {
    const html = renderToStaticMarkup(
      React.createElement(NavIcon, { tab, active: false, size: 16 })
    );
    expect(html).toContain('data-icon-variant="outline"');
    expect(html).toContain(`data-nav-tab="${tab}"`);
    expect(html).toContain('stroke-width="1.75"');
    expect(html).toContain('fill="none"');
  });

  it.each(tabs)('renders active NavIcon (%s) as filled variant', (tab) => {
    const html = renderToStaticMarkup(
      React.createElement(NavIcon, { tab, active: true, size: 16 })
    );
    expect(html).toContain('data-icon-variant="filled"');
    expect(html).toContain(`data-nav-tab="${tab}"`);
    expect(html).toContain('fill="currentColor"');
  });
});
