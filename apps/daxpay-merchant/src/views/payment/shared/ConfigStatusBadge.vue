<script lang="ts" setup>
  /**
   * 待配置角标(圆形感叹号 + 悬停缺失字段提示)
   *
   * 仅待配置渲染: configured=false 出橙色感叹号并悬停列出「未配置：xx、xx」;
   * true/undefined 不渲染(角标只承载「要处理」的信息, 已配置不显示; 2026-11-15 与 plus 版口径统一)。
   * 两种挂载形态: 默认行内(磁贴 #badge 插槽内使用); corner=true 时绝对定位到卡片右上角
   * (通道商户管理页功能卡这类直接挂在 a-card 下的场景)。
   * 运营端存在同构副本(apps/daxpay-admin/src/views/payment/shared), 改动需两端同步。
   */
  import { computed } from 'vue';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { translateFields } from './channelConfigField';

  defineOptions({ name: 'ConfigStatusBadge' });

  const props = withDefaults(
    defineProps<{
      /** 配置状态: false=有缺失(渲染角标) true/undefined=不渲染 */
      configured?: boolean;
      /** 角标定位: true=绝对定位到卡片右上角(直接挂在 a-card 下的功能卡用) */
      corner?: boolean;
      /** 缺失项(已翻译文案, 优先于 missingFields) */
      missing?: string[];
      /** 缺失字段码(组件内翻译; 传入已翻译的 missing 时忽略) */
      missingFields?: string[];
    }>(),
    {
      // 显式 undefined 默认值: 规避 Vue 布尔 prop 缺省转 false, 保留「不渲染」第三态
      configured: undefined,
      corner: false,
      missing: () => [],
      missingFields: () => [],
    },
  );

  /** 悬停提示: 列出缺失项(已翻译文案优先, 否则按字段码翻译; 无缺失信息时为空串) */
  const tooltip = computed(() => {
    const missingTexts = props.missing.length > 0 ? props.missing : (translateFields(props.missingFields) ?? []);
    if (missingTexts.length === 0) {
      return '';
    }
    // 未配置：{fields}(缺失项按语种分隔符拼接)
    return $t('payment.common.credentialStatus.missingTip', {
      fields: missingTexts.join($t('payment.common.credentialStatus.separator')),
    });
  });
</script>

<template>
  <a-tooltip v-if="configured === false" :title="tooltip">
    <IconifyIcon
      class="h-5 w-5 text-warning"
      :class="corner ? 'absolute right-3 top-3 z-10' : ''"
      icon="ant-design:exclamation-circle-filled"
    />
  </a-tooltip>
</template>
