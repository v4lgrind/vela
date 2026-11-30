import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { defineComponent, ref } from 'vue';

import { ToggleGroup, ToggleGroupItem } from './index';

const Themes = defineComponent({
  components: { ToggleGroup, ToggleGroupItem },
  setup: () => ({ theme: ref('dark') }),
  template: `
    <ToggleGroup type="single" v-model="theme">
      <ToggleGroupItem value="light">Light</ToggleGroupItem>
      <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
    </ToggleGroup>`,
});

describe('ToggleGroup (single choice)', () => {
  it('exposes a radio group with the chosen option checked', async () => {
    const wrapper = mount(Themes);
    expect(wrapper.find('[role="radiogroup"]').exists()).toBe(true);
    const [light, dark] = wrapper.findAll('button');
    expect(light.attributes()).toMatchObject({ role: 'radio', 'aria-checked': 'false' });
    expect(light.attributes('aria-pressed')).toBeUndefined();
    expect(dark.attributes()).toMatchObject({ role: 'radio', 'aria-checked': 'true' });

    await light.trigger('click');
    expect(light.attributes('aria-checked')).toBe('true');
    expect(dark.attributes('aria-checked')).toBe('false');
  });
});
