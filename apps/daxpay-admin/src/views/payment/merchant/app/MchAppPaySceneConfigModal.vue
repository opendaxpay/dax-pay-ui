<script lang="ts" setup>
  import { computed, ref } from 'vue';

  import { $t } from '@vben/locales';

  import { type DeviceQrCodeAllocWarningResult, DeviceQrCodeApi } from '#/api/payment/device/qrcode.api';
  import { MchAppInfoApi } from '#/api/payment/merchant/mch-app-info.api';
  import { PermCodes } from '#/constants/perm-codes';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';

  /**
   * 收款场景设置弹窗(运营端)
   *
   * 工作台「收款场景」磁贴直接打开: 一个应用级开关(码牌扫码默认分账) + 开启时的分账能力预警。
   * 内容单薄不单独占子页; 打开即编辑, 保存走聚焦端点 update-allocation 只改该字段。
   * 运营端与商户端同构, 差异仅在预警接口是否额外携带 mchNo。
   */
  defineOptions({ name: 'MchAppPaySceneConfigModal' });

  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  // 弹窗内开关与保存按钮均需应用管理权限
  const canManageApp = hasPermission(PermCodes.Merchant.App.MANAGE);

  // 弹窗开关(关闭请求统一经 computed setter 走脏检查确认)
  const visible = ref(false);
  const loading = ref(false);
  const saving = ref(false);
  // 加载失败: 禁止保存, 避免以默认值覆盖服务端已有配置
  const loadError = ref(false);

  const mchNo = ref('');
  const appId = ref('');
  const appName = ref('');

  // 码牌默认分账开关与保存基线
  const allocation = ref(false);
  const savedAllocation = ref(false);

  // 码牌分账能力预警清单(开启默认分账时提示将降级的扫码场景, 不阻断保存)
  const allocWarnings = ref<DeviceQrCodeAllocWarningResult[]>([]);

  const open = computed({
    get: () => visible.value,
    set: (value: boolean) => {
      if (value) {
        visible.value = true;
        return;
      }
      // 标题 X / ESC 关闭: 统一走未保存确认
      handleClose();
    },
  });

  /** 是否存在未保存修改 */
  function hasUnsavedEdit() {
    return allocation.value !== savedAllocation.value;
  }

  /**
   * 码牌分账能力预警: 开启默认分账时按应用预检(不阻断保存, 失败静默降级)
   */
  async function loadAllocWarnings() {
    if (!mchNo.value || !appId.value) {
      allocWarnings.value = [];
      return;
    }
    try {
      const { data } = await DeviceQrCodeApi.allocCapabilityWarning(mchNo.value, appId.value);
      allocWarnings.value = data || [];
    } catch {
      // 预警为辅助提示, 请求失败时不阻断页面
      allocWarnings.value = [];
    }
  }

  /**
   * 加载应用信息与码牌默认分账, 已开启时预检分账能力
   */
  async function loadScene() {
    if (!mchNo.value || !appId.value) {
      return;
    }
    loading.value = true;
    loadError.value = false;
    try {
      const appRes = await MchAppInfoApi.getByAppId(appId.value);
      const data = appRes.data || {};
      appName.value = data.appName || appName.value;
      allocation.value = data.allocation === true;
      savedAllocation.value = allocation.value;
      if (allocation.value) {
        await loadAllocWarnings();
      }
    } catch {
      // 加载失败不做默认值兜底: 保持错误态并禁止保存, 否则保存会覆盖服务端配置
      loadError.value = true;
    } finally {
      loading.value = false;
    }
  }

  /**
   * 打开弹窗并加载应用信息与分账能力预警
   */
  function show(params: { appId: string; appName?: string; mchNo: string }) {
    mchNo.value = params.mchNo;
    appId.value = params.appId;
    appName.value = params.appName || '';
    allocation.value = false;
    savedAllocation.value = false;
    allocWarnings.value = [];
    loadError.value = false;
    visible.value = true;
    void loadScene();
  }

  /**
   * 码牌默认分账开关切换: 开启时预检分账能力, 关闭时隐藏预警
   */
  function handleAllocationChange(checked: boolean | number | string) {
    if (!checked) {
      allocWarnings.value = [];
      return;
    }
    void loadAllocWarnings();
  }

  /**
   * 保存码牌默认分账(聚焦端点只改该字段, 不整对象覆盖应用信息)
   */
  async function handleSave() {
    if (!appId.value || saving.value || loadError.value) {
      return;
    }
    // 无改动直接关闭, 不发请求
    if (!hasUnsavedEdit()) {
      visible.value = false;
      return;
    }
    saving.value = true;
    try {
      await MchAppInfoApi.updateAllocation({ appId: appId.value, allocation: allocation.value });
      savedAllocation.value = allocation.value;
      message.success($t('payment.merchant.payScene.saveSuccess'));
      visible.value = false;
    } catch {
      // 请求错误已由拦截器统一提示, 停留弹窗供修正后重试
    } finally {
      saving.value = false;
    }
  }

  /**
   * 关闭弹窗: 有未保存修改时二次确认
   */
  function handleClose() {
    if (!hasUnsavedEdit()) {
      visible.value = false;
      return;
    }
    confirm({
      title: $t('payment.merchant.payScene.confirmLeaveTitle'),
      content: $t('payment.merchant.payScene.confirmLeaveDesc'),
      okText: $t('payment.merchant.payScene.discardChange'),
      cancelText: $t('payment.merchant.payScene.continueEdit'),
      okButtonProps: { danger: true },
      onOk() {
        visible.value = false;
      },
    });
  }

  defineExpose({ show });
</script>

<template>
  <a-modal v-model:open="open" :width="520" :mask-closable="false" :keyboard="false" :destroy-on-hidden="true">
    <template #title>
      <span>{{ $t('payment.merchant.payScene.title') }}</span>
      <span v-if="appName" class="modal-app-name">{{ appName }}</span>
    </template>

    <a-spin :spinning="loading">
      <!-- 加载失败: 明确提示并禁止保存 -->
      <div v-if="loadError" class="modal-alert">
        <a-alert type="error" show-icon :message="$t('common.loadFailed')" />
      </div>

      <div class="config-card">
        <!-- 码牌收款: 默认分账开关 -->
        <div class="config-row">
          <div class="config-row__main">
            <div class="config-row__label">{{ $t('payment.merchant.payScene.qrcodeAllocation') }}</div>
            <div class="config-row__desc">{{ $t('payment.merchant.payScene.qrcodeAllocationHint') }}</div>
          </div>
          <a-switch v-model:checked="allocation" :disabled="!canManageApp" @change="handleAllocationChange" />
        </div>
      </div>

      <!-- 分账能力预警: 开启默认分账时提示将降级的扫码场景(不阻断保存) -->
      <div v-if="allocation && allocWarnings.length > 0" class="mt-4">
        <a-alert type="warning" show-icon>
          <template #message>{{ $t('payment.merchant.payScene.allocWarningTitle') }}</template>
          <template #description>
            <div>{{ $t('payment.merchant.payScene.allocWarningDesc') }}</div>
            <div v-for="(item, index) in allocWarnings" :key="index" class="mt-1">
              ·
              {{ $t(`payment.device.qrcode.clientEnv.${item.clientEnv}`) }}
              {{ $t(`payment.device.qrcode.payForm.${item.payForm}`) }}
              （{{ item.product }}）
            </div>
          </template>
        </a-alert>
      </div>
    </a-spin>

    <template #footer>
      <a-space :size="8">
        <a-button @click="handleClose">{{ canManageApp ? $t('common.cancel') : $t('common.close') }}</a-button>
        <a-button v-if="canManageApp" type="primary" :loading="saving" :disabled="loadError" @click="handleSave">
          {{ $t('common.save') }}
        </a-button>
      </a-space>
    </template>
  </a-modal>
</template>

<style scoped>
  /* 弹窗副标题: 当前应用名 */
  .modal-app-name {
    margin-left: 8px;
    font-size: 12px;
    font-weight: 400;
    color: hsl(var(--muted-foreground));
  }

  .modal-alert {
    margin-bottom: 16px;
  }

  /* 配置项容器: 与收款播报配置弹窗同款 */
  .config-card {
    overflow: hidden;
    background: hsl(var(--card));
    border: 1px solid hsl(var(--border));
    border-radius: 10px;
  }

  .config-row {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
    padding: 14px 16px;
  }

  .config-row__main {
    flex: 1;
    min-width: 0;
  }

  .config-row__label {
    font-size: 14px;
    font-weight: 500;
    color: hsl(var(--foreground));
  }

  .config-row__desc {
    margin-top: 3px;
    font-size: 12px;
    line-height: 1.6;
    color: hsl(var(--muted-foreground));
  }
</style>
