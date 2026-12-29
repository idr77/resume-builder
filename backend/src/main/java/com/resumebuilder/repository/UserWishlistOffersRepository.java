package com.resumebuilder.repository;

import com.resumebuilder.entity.UserWishlistOffers;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.UUID;

@Repository
public interface UserWishlistOffersRepository extends JpaRepository<UserWishlistOffers, UUID> {
}
