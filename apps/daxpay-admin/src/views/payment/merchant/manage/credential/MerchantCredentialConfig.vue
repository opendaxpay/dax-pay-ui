<script lang="ts" setup>
  import { computed, onMounted, ref } from 'vue';
  import { useRouter } from 'vue-router';

  import { $t } from '@vben/locales';
  import { formatDateTime } from '@vben/utils';

  import { IconifyIcon } from '@vben-core/icons';

  import { PageShell } from '@daxpay/ui-biz/components/page-shell';
  import { useDynamicTabTitle } from '@daxpay/ui-biz/hooks/useDynamicTabTitle';
  import { useClipboard } from '@vueuse/core';

  import {
    MerchantCredentialApi,
    type MerchantCredentialParam,
    type MerchantCredentialResult,
  } from '#/api/payment/merchant/credential.api';
  import { KeyGenApi } from '#/api/payment/merchant/key-gen.api';
  import { MerchantApi, type MerchantInfo } from '#/api/payment/merchant/merchant.api';
  import RouteQueryMissingState from '#/components/route/RouteQueryMissingState.vue';
  import { PermCodes } from '#/constants/perm-codes';
  import { useFormEdit } from '#/hooks/useFormEdit';
  import { useMessage } from '#/hooks/useMessage';
  import { usePermission } from '#/hooks/usePermission';
  import { useRequiredRouteQuery } from '#/hooks/useRequiredRouteQuery';
  import CredentialStatusTag from '#/views/payment/shared/CredentialStatusTag.vue';

  defineOptions({ name: 'MerchantCredentialConfig' });

  const router = useRouter();

  const routeContext = useRequiredRouteQuery({
    keys: ['mchNo'],
    messageKey: 'payment.common.route.missingMchNo',
    fallbackPath: '/payment/merchant',
  });
  // 模板不解包普通对象, 必须解构为顶层绑定, 否则缺参占位恒不渲染
  const { isValid: routeValid } = routeContext;
  const { diffForm } = useFormEdit();
  const { copy } = useClipboard();
  const { confirm, message } = useMessage();
  const { hasPermission } = usePermission();

  const loading = ref(false);
  const saving = ref(false);
  // 编辑模式
  const isEditing = ref(false);
  const mchNo = computed(() => routeContext.query.value.mchNo);
  const { setTabObjectTitle } = useDynamicTabTitle($t('payment.merchant.credential.credential.title'));
  const merchantInfo = ref<MerchantInfo>({});
  // 表单数据
  const formState = ref<MerchantCredentialResult>({});
  // 原始脱敏数据，用于 diffForm 比对
  const originalForm = ref<MerchantCredentialResult>({});
  // 对接配置是否已加载（平台公钥状态标签加载前不渲染，避免闪现「平台侧未配置」）
  const loaded = ref(false);
  // RSA密钥对弹窗
  const keyPairVisible = ref(false);
  const privateKeyContent = ref('');

  /** 平台公钥配置状态（平台侧注入，非空即已配置；加载前 undefined 不渲染标签） */
  const platformKeyConfigured = computed(() => (loaded.value ? !!originalForm.value.platformPublicKey : undefined));

  /** 通信密钥脱敏摘要（后端前 6 后 6 脱敏回显，压缩为「前段******后段」便于核对） */
  const secretKeyPreview = computed(() => maskedPreview(originalForm.value.secretKey));

  /** 商户公钥状态行（未配置不展示；已配置提示留空保留，输入新值提示将替换原值） */
  const publicKeyStatusText = computed(() => {
    if (!originalForm.value.publicKeyConfigured) {
      return '';
    }
    const current = formState.value.publicKey;
    if (current && current !== originalForm.value.publicKey) {
      // 保存后将替换原密钥
      return $t('payment.common.secretStatus.willReplaceNoReference');
    }
    // 已配置 · 留空保存则保留原值
    return $t('payment.common.secretStatus.configuredNoPreview');
  });

  /** 通信密钥状态行（同商户公钥，附脱敏摘要；表单回显为脱敏串，未改动/留空均不覆盖原值） */
  const secretKeyStatusText = computed(() => {
    if (!originalForm.value.secretKeyConfigured) {
      return '';
    }
    const preview = secretKeyPreview.value;
    const current = formState.value.secretKey;
    if (current && current !== originalForm.value.secretKey) {
      // 保存后将替换原密钥（脱敏摘要）
      return preview
        ? $t('payment.common.secretStatus.willReplace', { reference: preview })
        : $t('payment.common.secretStatus.willReplaceNoReference');
    }
    // 已配置 · 脱敏摘要 · 留空保存则保留原值
    return preview
      ? $t('payment.common.secretStatus.configured', { preview })
      : $t('payment.common.secretStatus.configuredNoPreview');
  });

  /** 最近配置时间（头部描述区；任一商户侧密钥已配置才展示，自动建档空行的时间不代表配置时间） */
  const lastConfiguredText = computed(() => {
    const { lastModifiedTime, publicKeyConfigured, secretKeyConfigured } = originalForm.value;
    if (!lastModifiedTime || !(publicKeyConfigured || secretKeyConfigured)) {
      return '';
    }
    // 最近配置时间：{time}
    return $t('payment.merchant.credential.credential.lastConfiguredTime', {
      time: formatDateTime(lastModifiedTime),
    });
  });

  /**
   * 加载商户信息
   */
  async function loadMerchantInfo() {
    if (!mchNo.value) return;
    const { data } = await MerchantApi.findByMchNo(mchNo.value);
    merchantInfo.value = data || {};
    // 页签标题动态化为「{商户名} · 对接配置」
    setTabObjectTitle(data?.mchName || '');
  }

  /**
   * 加载对接配置
   */
  async function loadConfig() {
    if (!mchNo.value) return;
    loading.value = true;
    const { data } = await MerchantCredentialApi.findByMchNo(mchNo.value);
    formState.value = data || {};
    originalForm.value = { ...data };
    loaded.value = true;
    loading.value = false;
  }

  /**
   * 脱敏串摘要：取首尾连续明文各 6 位，中间以固定 6 星压缩（如 abcdef******uvwxyz）
   * 无星号（非脱敏形态，防明文外露）或单侧无明文（短值全遮）时返回空，状态行不带摘要
   */
  function maskedPreview(masked?: string) {
    if (!masked || !masked.includes('*')) {
      return '';
    }
    const head = /^[^*]*/.exec(masked)?.[0] ?? '';
    const tail = /[^*]*$/.exec(masked)?.[0] ?? '';
    if (!head || !tail) {
      return '';
    }
    return `${head.slice(0, 6)}******${tail.slice(-6)}`;
  }

  /**
   * 进入编辑模式
   */
  function handleEdit() {
    isEditing.value = true;
  }

  /**
   * 取消编辑
   */
  function handleCancel() {
    confirm({
      title: $t('common.confirm'),
      content: $t('common.confirmCancelContent'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        await loadConfig();
        isEditing.value = false;
      },
    });
  }

  /**
   * 生成RSA密钥对
   */
  async function handleGenRsaKeyPair() {
    // 如果公钥已存在，需要二次确认
    if (formState.value.publicKey) {
      confirm({
        title: $t('common.confirm'),
        content: $t('payment.merchant.credential.credential.confirmGenPublicKey'),
        okText: $t('common.okText'),
        cancelText: $t('common.cancelText'),
        onOk: async () => {
          await doGenRsaKeyPair();
        },
      });
    } else {
      await doGenRsaKeyPair();
    }
  }

  /**
   * 执行生成RSA密钥对
   */
  async function doGenRsaKeyPair() {
    const { data } = await KeyGenApi.genRsaKeyPair();
    if (data) {
      // 公钥填入表单
      formState.value.publicKey = data.publicKey;
      // 私钥弹窗展示
      privateKeyContent.value = data.privateKey!;
      keyPairVisible.value = true;
    }
  }

  /**
   * 生成AES通信密钥
   */
  async function handleGenAesSecretKey() {
    // 如果密钥已存在，需要二次确认
    if (formState.value.secretKey) {
      confirm({
        title: $t('common.confirm'),
        content: $t('payment.merchant.credential.credential.confirmGenSecretKey'),
        okText: $t('common.okText'),
        cancelText: $t('common.cancelText'),
        onOk: async () => {
          await doGenAesSecretKey();
        },
      });
    } else {
      await doGenAesSecretKey();
    }
  }

  /**
   * 执行生成AES通信密钥
   */
  async function doGenAesSecretKey() {
    const { data } = await KeyGenApi.genAesSecretKey();
    if (data) {
      formState.value.secretKey = data;
    }
  }

  /**
   * 复制到剪贴板
   */
  function handleCopy(text: string) {
    copy(text);
    message.success($t('payment.merchant.credential.credential.copySuccess'));
  }

  /**
   * 保存配置
   */
  function handleSave() {
    confirm({
      title: $t('common.confirm'),
      content: $t('payment.merchant.credential.credential.confirmSave'),
      okText: $t('common.okText'),
      cancelText: $t('common.cancelText'),
      onOk: async () => {
        saving.value = true;
        // 使用 diffForm 处理敏感字段，未修改的字段返回 undefined（公钥可公开，仅通信密钥需脱敏防回写）
        const sensitiveData = diffForm(originalForm, formState, 'secretKey');
        const submitData: MerchantCredentialParam = {
          ...formState.value,
          ...sensitiveData,
          mchNo: mchNo.value,
        };
        await MerchantCredentialApi.update(submitData);
        message.success($t('payment.merchant.credential.credential.saveSuccess'));
        saving.value = false;
        isEditing.value = false;
        // 重新加载配置
        await loadConfig();
      },
    });
  }

  /**
   * 返回工作台
   */
  function handleBack() {
    router.push({
      path: '/payment/merchant/manage',
      query: { mchNo: mchNo.value },
    });
  }

  onMounted(() => {
    if (!routeContext.isValid.value) {
      return;
    }
    loadMerchantInfo();
    loadConfig();
  });
</script>

<template>
  <RouteQueryMissingState
    v-if="!routeValid"
    :description="$t('payment.common.route.missingMchNo')"
    :back-text="$t('payment.merchant.workbench.workbench.backToList')"
    @back="routeContext.goFallback"
  />
  <PageShell
    v-else
    back
    :title="$t('payment.merchant.credential.credential.title')"
    :name="merchantInfo.mchName || ''"
    :description="lastConfiguredText"
    :loading="loading"
    @back="handleBack"
  >
    <!-- 国际化：对接配置 -->
    <template #actions>
      <template v-if="!isEditing">
        <a-button v-if="hasPermission(PermCodes.Merchant.Credential.MANAGE)" type="primary" @click="handleEdit">{{
          $t('common.edit')
        }}</a-button>
      </template>
      <template v-else>
        <a-button @click="handleCancel">{{ $t('common.cancelText') }}</a-button>
        <a-button
          v-if="hasPermission(PermCodes.Merchant.Credential.MANAGE)"
          type="primary"
          :loading="saving"
          @click="handleSave"
        >
          {{ $t('common.save') }}
        </a-button>
      </template>
    </template>

    <div class="credential-form-container max-w-4xl px-4 py-2">
      <!-- 信息提示 -->
      <div class="info-banner">
        <IconifyIcon icon="ant-design:info-circle-filled" />
        <!-- 国际化：商户 API 配置用于接口调用时的身份验证与数据加解密，请妥善保管密钥信息 -->
        <span>{{ $t('payment.merchant.credential.credential.infoBanner') }}</span>
      </div>

      <a-form layout="vertical" class="module-form">
        <!-- 平台公钥（只读） -->
        <!-- 国际化：平台公钥 -->
        <a-form-item :tooltip="$t('payment.merchant.credential.credential.platformPublicKeyTooltip')">
          <template #label>
            <span class="inline-flex items-center gap-2">
              {{ $t('payment.merchant.credential.credential.platformPublicKey') }}
              <!-- 国际化：已配置 / 平台侧未配置 -->
              <CredentialStatusTag
                :configured="platformKeyConfigured"
                :pending-text="$t('payment.merchant.credential.credential.platformKeyNotConfigured')"
              />
            </span>
          </template>
          <div class="textarea-wrapper">
            <a-textarea
              :value="formState.platformPublicKey"
              :placeholder="$t('payment.merchant.credential.credential.platformPublicKeyPlaceholder')"
              :rows="3"
              readonly
              class="readonly-textarea"
            />
            <div class="textarea-actions">
              <a-button type="link" size="small" @click="handleCopy(formState.platformPublicKey || '')">
                <template #icon>
                  <IconifyIcon icon="ant-design:copy-outlined" />
                </template>
                <!-- 国际化：复制 -->
                {{ $t('payment.merchant.credential.credential.copy') }}
              </a-button>
            </div>
          </div>
        </a-form-item>

        <!-- 商户公钥 -->
        <!-- 国际化：商户公钥 -->
        <a-form-item :tooltip="$t('payment.merchant.credential.credential.publicKeyTooltip')">
          <template #label>
            <span class="inline-flex items-center gap-2">
              {{ $t('payment.merchant.credential.credential.publicKey') }}
              <!-- 国际化：已配置 / 待配置 -->
              <CredentialStatusTag :configured="originalForm.publicKeyConfigured" />
            </span>
          </template>
          <div class="textarea-wrapper">
            <a-textarea
              v-model:value="formState.publicKey"
              :placeholder="$t('payment.merchant.credential.credential.publicKeyPlaceholder')"
              :rows="3"
              :disabled="!isEditing"
              allow-clear
            />
            <div class="textarea-actions">
              <a-button type="link" size="small" :disabled="!isEditing" @click="handleGenRsaKeyPair">
                <template #icon>
                  <IconifyIcon icon="ant-design:key-outlined" />
                </template>
                <!-- 国际化：生成密钥对 -->
                {{ $t('payment.merchant.credential.credential.genRsaKeyPair') }}
              </a-button>
            </div>
          </div>
          <!-- 状态行：已配置 · 留空保存则保留原值 / 保存后将替换原密钥（未配置不渲染） -->
          <template v-if="publicKeyStatusText" #extra>
            <span class="text-xs text-muted-foreground">{{ publicKeyStatusText }}</span>
          </template>
        </a-form-item>

        <!-- 通信密钥 -->
        <!-- 国际化：通信密钥 -->
        <a-form-item :tooltip="$t('payment.merchant.credential.credential.secretKeyTooltip')">
          <template #label>
            <span class="inline-flex items-center gap-2">
              {{ $t('payment.merchant.credential.credential.secretKey') }}
              <!-- 国际化：已配置 / 待配置 -->
              <CredentialStatusTag :configured="originalForm.secretKeyConfigured" />
            </span>
          </template>
          <div class="flex gap-2">
            <a-input
              v-model:value="formState.secretKey"
              :placeholder="$t('payment.merchant.credential.credential.secretKeyPlaceholder')"
              :disabled="!isEditing"
              class="flex-1"
              allow-clear
            />
            <a-button type="primary" ghost :disabled="!isEditing" @click="handleGenAesSecretKey">
              <!-- 国际化：生成密钥 -->
              {{ $t('payment.merchant.credential.credential.genAesSecretKey') }}
            </a-button>
          </div>
          <!-- 状态行：已配置 · 脱敏摘要 · 留空保存则保留原值 / 保存后将替换原密钥（未配置不渲染） -->
          <template v-if="secretKeyStatusText" #extra>
            <span class="text-xs text-muted-foreground">{{ secretKeyStatusText }}</span>
          </template>
        </a-form-item>
      </a-form>
    </div>

    <!-- RSA密钥对弹窗 -->
    <!-- 国际化：RSA密钥对 -->
    <a-modal
      v-model:open="keyPairVisible"
      :title="$t('payment.merchant.credential.credential.genKeyPairTitle')"
      :footer="null"
      width="640px"
      :mask-closable="false"
    >
      <div class="space-y-4">
        <div class="info-banner warning">
          <IconifyIcon icon="ant-design:warning-filled" />
          <!-- 国际化：私钥仅在此处展示一次，请务必妥善保管，丢失无法找回 -->
          <span>{{ $t('payment.merchant.credential.credential.privateKeyWarning') }}</span>
        </div>
        <div>
          <div class="mb-2 flex items-center justify-between">
            <!-- 国际化：私钥 -->
            <span class="font-medium text-foreground">{{
              $t('payment.merchant.credential.credential.privateKey')
            }}</span>
            <a-button size="small" type="primary" ghost @click="handleCopy(privateKeyContent)">
              <template #icon>
                <IconifyIcon icon="ant-design:copy-outlined" />
              </template>
              <!-- 国际化：复制 -->
              {{ $t('payment.merchant.credential.credential.copy') }}
            </a-button>
          </div>
          <div class="textarea-wrapper">
            <a-textarea :value="privateKeyContent" :rows="10" readonly class="readonly-textarea font-mono" />
          </div>
        </div>
      </div>
    </a-modal>
  </PageShell>
</template>

<style scoped lang="less">
  .credential-form-container {
    margin: 0 auto;
  }

  .module-form {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .info-banner {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    background-color: hsl(var(--primary) / 5%);
    border: 1px solid hsl(var(--primary) / 20%);
    border-radius: 8px;
    margin-bottom: 24px;
    color: hsl(var(--foreground));
    font-size: 13px;

    :deep(.iconify) {
      color: hsl(var(--primary));
      font-size: 18px;
    }

    &.warning {
      background-color: hsl(var(--warning) / 5%);
      border-color: hsl(var(--warning) / 20%);
      :deep(.iconify) {
        color: hsl(var(--warning));
      }
    }
  }

  .textarea-wrapper {
    position: relative;
    border: 1px solid hsl(var(--border));
    border-radius: 6px;
    overflow: hidden;
    transition: all 0.3s;
    background: hsl(var(--card));

    &:hover {
      border-color: hsl(var(--primary) / 50%);
    }

    &:focus-within {
      border-color: hsl(var(--primary));
      box-shadow: 0 0 0 2px hsl(var(--primary) / 20%);
    }

    :deep(.ant-input) {
      border: none;
      box-shadow: none;
      padding: 12px;
      font-size: 13px;
      resize: none;
      background: transparent;
      color: hsl(var(--foreground));

      &:focus {
        box-shadow: none;
      }

      &::placeholder {
        color: hsl(var(--muted-foreground));
      }
    }

    .readonly-textarea {
      background-color: hsl(var(--muted) / 50%);
      cursor: default;

      :deep(.ant-input) {
        cursor: default;
      }
    }

    .textarea-actions {
      background: hsl(var(--muted) / 30%);
      padding: 6px 12px;
      display: flex;
      justify-content: flex-end;
      border-top: 1px solid hsl(var(--border));
    }
  }

  :deep(.ant-form-item) {
    margin-bottom: 24px;

    .ant-form-item-label {
      padding-bottom: 8px;

      label {
        font-weight: 600;
        color: hsl(var(--foreground));
      }
    }
  }

  :deep(.ant-input-disabled) {
    background-color: hsl(var(--muted) / 30%);
    color: hsl(var(--muted-foreground));
    cursor: not-allowed;

    &:hover {
      border-color: hsl(var(--border));
    }
  }

  :deep(.ant-btn-disabled) {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .font-mono {
    font-family: SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace;
  }
</style>
