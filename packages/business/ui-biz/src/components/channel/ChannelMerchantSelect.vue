<script lang="ts" setup>
  import type { ChannelMchOption } from '../../types/web';

  import { computed } from 'vue';

  import { EntityOption } from '../entity-option';
  import ChannelLogo from './ChannelLogo.vue';

  /**
   * 通道商户下拉选择
   *
   * - 选项数据由调用方通过 `options` 传入(类型 [ChannelMchOption], 含 product/channel 字段)
   * - 下拉项与选中态都会渲染支付产品图标(通过 [ChannelLogo] 派生, 经 [EntityOption] 的 prefix 插槽居于最左)
   * - 右侧编号列为通道商户号(channelMchNo), 名称重复时图标与编号可辅助区分
   * - 本地搜索同时匹配通道商户名称与通道商户号, 不区分大小写
   * - 不加停用灰签: [ChannelMchOption] 无 status 字段, 后端候选集已按启用过滤
   */
  const props = withDefaults(
    defineProps<{
      allowClear?: boolean;
      disabled?: boolean;
      /** 通道商户候选, 携带 product/channel 用于显示图标 */
      options?: ChannelMchOption[];
      placeholder?: string;
      /** 自定义下拉尺寸的 class */
      rootClassName?: string;
      /** 是否启用搜索(默认开启) */
      showSearch?: boolean;
      /** 当前选中的通道商户号 */
      value?: string;
    }>(),
    {
      value: '',
      options: () => [],
      placeholder: '',
      disabled: false,
      allowClear: true,
      showSearch: true,
      rootClassName: '',
    },
  );

  const emit = defineEmits<{
    (e: 'update:value', val: string | undefined): void;
    (e: 'change', val: string | undefined, option?: ChannelMchOption): void;
  }>();

  const innerOptions = computed(() => props.options);

  // 选中态根据 value 查回 option 拿 product/channel 渲染图标
  const selectedOption = computed<ChannelMchOption | undefined>(() =>
    innerOptions.value.find((o) => o.value === props.value),
  );

  function onChange(val: string | undefined, option: ChannelMchOption | undefined) {
    emit('update:value', val);
    emit('change', val, option);
  }

  /**
   * 选项视图
   *
   * antdv-next 的 optionRender/filterOption 插槽参数是扁平项 { label, value, data: 原始选项 },
   * 本组件 options 项本身就是 { label, value, ...ChannelMchOption } 扁平形, option.data 指向它;
   * 兼容外层再包一层 data 的形态, 统一解出 [ChannelMchOption]。
   */
  function optionView(option: any): ChannelMchOption | undefined {
    const raw = option?.data ?? option;
    const item = (raw?.data ?? raw) as ChannelMchOption | undefined;
    return item?.value || item?.channelMchNo ? item : undefined;
  }

  /** 本地过滤: 名称(label/channelMerchantName)与通道商户号(channelMchNo/value)同时匹配, 不区分大小写 */
  function filterOption(input: string, option: any) {
    const keyword = input.trim().toLowerCase();
    if (!keyword) {
      return true;
    }
    const item = optionView(option);
    const name = String(item?.label ?? item?.channelMerchantName ?? '').toLowerCase();
    const no = String(item?.channelMchNo ?? item?.value ?? '').toLowerCase();
    return name.includes(keyword) || no.includes(keyword);
  }
</script>

<template>
  <a-select
    :value="value"
    :options="innerOptions"
    :placeholder="placeholder"
    :disabled="disabled"
    :allow-clear="allowClear"
    :show-search="showSearch"
    :class="rootClassName"
    :filter-option="filterOption"
    option-label-prop="label"
    @change="onChange"
  >
    <template #optionRender="{ option }">
      <EntityOption
        v-if="optionView(option)"
        :name="optionView(option)!.label"
        :no="optionView(option)!.channelMchNo || optionView(option)!.value"
      >
        <!-- 支付产品图标(优先产品级, 回退到通道级), 必须保留最左: 同商户多产品的首要识别信息 -->
        <template #prefix>
          <ChannelLogo
            :product="optionView(option)!.product"
            :channel="optionView(option)!.channel"
            :size="18"
          />
        </template>
      </EntityOption>
      <span v-else>{{ option.label }}</span>
    </template>
    <template #labelRender>
      <EntityOption
        v-if="selectedOption"
        :name="selectedOption.label"
        :no="selectedOption.channelMchNo || selectedOption.value"
        inline
      >
        <template #prefix>
          <ChannelLogo :product="selectedOption.product" :channel="selectedOption.channel" :size="14" />
        </template>
      </EntityOption>
      <span v-else>{{ value }}</span>
    </template>
  </a-select>
</template>
