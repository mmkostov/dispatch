from pathlib import Path
from typing import Protocol

from app.core.config import settings


class ObjectStorageProvider(Protocol):
    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str: ...
    def get_bytes(self, key: str) -> bytes: ...
    def delete(self, key: str) -> None: ...
    def exists(self, key: str) -> bool: ...


class LocalFilesystemStorageProvider:
    def __init__(self, base_dir: str) -> None:
        self._base = Path(base_dir).resolve()
        self._base.mkdir(parents=True, exist_ok=True)

    def _safe_path(self, key: str) -> Path:
        clean_key = key.lstrip("/").replace("..", "")
        target = (self._base / clean_key).resolve()
        if not str(target).startswith(str(self._base)):
            raise ValueError("Invalid storage key path traversal attempt")
        return target

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        target = self._safe_path(key)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return key

    def get_bytes(self, key: str) -> bytes:
        target = self._safe_path(key)
        if not target.exists():
            raise FileNotFoundError(f"Object not found: {key}")
        return target.read_bytes()

    def delete(self, key: str) -> None:
        target = self._safe_path(key)
        if target.exists():
            target.unlink()

    def exists(self, key: str) -> bool:
        return self._safe_path(key).exists()


class AzureBlobStorageProvider:
    def __init__(self, account_url: str, container_name: str) -> None:
        self._account_url = account_url
        self._container_name = container_name

    def _client(self):
        from azure.identity import DefaultAzureCredential
        from azure.storage.blob import BlobServiceClient

        credential = DefaultAzureCredential()
        return BlobServiceClient(account_url=self._account_url, credential=credential)

    def put_bytes(self, key: str, data: bytes, content_type: str = "application/octet-stream") -> str:
        from azure.storage.blob import ContentSettings

        with self._client() as service:
            blob_client = service.get_blob_client(container=self._container_name, blob=key)
            blob_client.upload_blob(
                data,
                overwrite=True,
                content_settings=ContentSettings(content_type=content_type),
            )
        return key

    def get_bytes(self, key: str) -> bytes:
        with self._client() as service:
            blob_client = service.get_blob_client(container=self._container_name, blob=key)
            return blob_client.download_blob().readall()

    def delete(self, key: str) -> None:
        with self._client() as service:
            blob_client = service.get_blob_client(container=self._container_name, blob=key)
            blob_client.delete_blob(delete_snapshots="include")

    def exists(self, key: str) -> bool:
        with self._client() as service:
            blob_client = service.get_blob_client(container=self._container_name, blob=key)
            return bool(blob_client.exists())


def get_storage_provider() -> ObjectStorageProvider:
    if (
        settings.DISPATCH_PROVIDER_MODE == "azure"
        and settings.AZURE_STORAGE_ACCOUNT_URL
    ):
        return AzureBlobStorageProvider(
            account_url=settings.AZURE_STORAGE_ACCOUNT_URL,
            container_name=settings.AZURE_STORAGE_CONTAINER,
        )
    return LocalFilesystemStorageProvider(settings.LOCAL_STORAGE_PATH)
