<script lang="ts" setup>
  import type { WorkbenchTile, WorkbenchTileGroup } from '@daxpay/ui-biz/components/workbench-tile';

  import type { ProductBindingCheckResult } from '#/api/payment/check/product-binding-check.api';

  import { computed, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';

  import { IconifyIcon } from '@vben-core/icons';

  import { WorkbenchTileGrid } from '@daxpay/ui-biz/components/workbench-tile';

  import { ProductBindingCheckApi } from '#/api/payment/check/product-binding-check.api';
  import WechatIsvConfigEdit from '#/views/payment/channel/wechat/config/WechatIsvConfigEdit.vue';
  import PlatformAppCapability from '#/views/payment/wx/platform/PlatformAppCapability.vue';

  defineOptions({ name: 'WechatIsvManage' });

  /** 通道商户工作台磁贴: 通用磁贴 + 配置检查动作标识/跳转路由 */
  interface ChannelWorkbenchTile extends WorkbenchTile {
    /** 配置检查动作标识(绑定检查结果按 action 匹配) */
    checkAction?: string;
    /** 卡片跳转路由(不带时由 key 分支处理) */
    route?: string;
  }

  /** 通道商户工作台分组: 通用分组 + 自定义磁贴类型 */
  interface ChannelWorkbenchGroup extends Omit<WorkbenchTileGroup, 'cards'> {
    cards: ChannelWorkbenchTile[];
  }

  const router = useRouter();
  const mchKeyEditRef = ref<InstanceType<typeof WechatIsvConfigEdit> | null>(null);
  const capabilityRef = ref<InstanceType<typeof PlatformAppCapability> | null>(null);

  // 绑定检查结果
  const checkResult = ref<null | ProductBindingCheckResult>(null);

  /** 功能卡片配置 */
  const functionCards = computed<ChannelWorkbenchGroup[]>(() => [
    {
      group: $t('payment.channel.wechatManage.groupConfig'),
      color: 'blue',
      cards: [
        {
          key: 'mchKey',
          title: $t('payment.channel.wechatManage.cardMchKey'),
          icon: 'ant-design:key-outlined',
          description: $t('payment.channel.wechatManage.cardMchKeyDesc'),
          // 密钥配置检查动作标识
          checkAction: 'openKeyConfig',
        },
      ],
    },
    {
      group: $t('payment.channel.wechatManage.groupApp'),
      color: 'green',
      cards: [
        {
          key: 'isvApp',
          title: $t('payment.channel.wechatManage.cardIsvApp'),
          icon: 'ant-design:appstore-outlined',
          description: $t('payment.channel.wechatManage.cardIsvAppDesc'),
          // 跳转微信应用 Hub（平台 Tab）
          route: '/payment/wx/app?tab=platform',
        },
        {
          key: 'capabilityBinding',
          // 本产品平台默认能力
          title: $t('payment.wx.app.productCapabilityTitle'),
          icon: 'ant-design:api-outlined',
          // 为本支付产品配置平台级默认应用
          description: $t('payment.wx.app.productCapabilityDesc'),
          // 平台能力检查动作标识
          checkAction: 'openPlatformCapability',
        },
      ],
    },
  ]);

  /** 全部磁贴(网格只回传 key, 这里按 key 反查以复用 checkAction/route 等字段) */
  const allTiles = computed(() => functionCards.value.flatMap((g) => g.cards));

  /** 根据动作标识获取卡片配置状态: true=全部已配置, false=有未配置, null=无检查项 */
  function getCardStatus(action?: string): boolean | null {
    if (!action || !checkResult.value) {
      return null;
    }
    const items = checkResult.value.items.filter((i) => i.action === action);
    if (items.length === 0) {
      return null;
    }
    return items.every((i) => i.configured);
  }

  /** 卡片配置状态(按卡片 key 索引, 供磁贴 #badge 插槽使用; null=无检查项) */
  const cardStatusByKey = computed<Record<string, boolean | null>>(() => {
    const map: Record<string, boolean | null> = {};
    allTiles.value.forEach((card) => {
      map[card.key] = getCardStatus(card.checkAction);
    });
    return map;
  });

  /** 加载绑定检查结果 */
  async function loadCheck() {
    try {
      const res = await ProductBindingCheckApi.check('wechat_isv');
      checkResult.value = res.data;
    } catch {
      // 检查失败时不阻塞页面, 仅不展示检查状态
      checkResult.value = null;
    }
  }

  /** 初始化（由分发页调用，平台为唯一服务商，无需服务商号） */
  async function init() {
    await loadCheck();
  }

  /** 卡片点击(网格只回传 key, 这里按 key 反查磁贴配置) */
  function handleCardSelect(key: string) {
    const card = allTiles.value.find((c) => c.key === key);
    if (!card) {
      return;
    }
    if (card.key === 'mchKey') {
      mchKeyEditRef.value?.init();
      return;
    }
    if (card.key === 'capabilityBinding') {
      capabilityRef.value?.show('wechat_isv');
      return;
    }
    if (card.route) {
      // 支持带 query 的完整 path
      router.push(card.route);
    }
  }

  /** 配置保存后刷新检查结果 */
  function handleSaved() {
    loadCheck();
  }

  defineExpose({ init });
</script>

<template>
  <div class="py-4">
    <WorkbenchTileGrid :groups="functionCards" @select="handleCardSelect">
      <!-- 卡片配置状态徽标 -->
      <template #badge="{ card }">
        <a-tooltip
          v-if="cardStatusByKey[card.key] !== null"
          :title="
            cardStatusByKey[card.key]
              ? $t('productBindingCheck.summary.allDone')
              : $t('productBindingCheck.summary.pending')
          "
        >
          <IconifyIcon
            :icon="
              cardStatusByKey[card.key] ? 'ant-design:check-circle-filled' : 'ant-design:exclamation-circle-filled'
            "
            :class="cardStatusByKey[card.key] ? 'h-5 w-5 text-success' : 'h-5 w-5 text-warning'"
          />
        </a-tooltip>
      </template>
    </WorkbenchTileGrid>
    <WechatIsvConfigEdit ref="mchKeyEditRef" @saved="handleSaved" />

    <PlatformAppCapability ref="capabilityRef" @ok="handleSaved" />
  </div>
</template>
