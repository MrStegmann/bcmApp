package com.basketapp.bcmserver.domain.exception;

/**
 * Thrown when an update request specifies an expectedVersion that does not match
 * the current persisted version of the target resource.
 */
public class SyncConflictException extends DomainException {

    private static final long serialVersionUID = 1L;

    private final String resourceType;
    private final Long resourceId;
    private final Long expectedVersion;
    private final Long currentVersion;

    public SyncConflictException(
            String resourceType,
            Long resourceId,
            Long expectedVersion,
            Long currentVersion
    ) {
        super(String.format(
                "Resource version mismatch: expected %d, current %d.",
                expectedVersion,
                currentVersion
        ));
        this.resourceType = resourceType;
        this.resourceId = resourceId;
        this.expectedVersion = expectedVersion;
        this.currentVersion = currentVersion;
    }

    public String getResourceType() {
        return resourceType;
    }

    public Long getResourceId() {
        return resourceId;
    }

    public Long getExpectedVersion() {
        return expectedVersion;
    }

    public Long getCurrentVersion() {
        return currentVersion;
    }
}
