package com.restaurant.auth_service.repository;

import com.restaurant.auth_service.model.OnlineCustomer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface OnlineCustomerRepository extends JpaRepository<OnlineCustomer, String> {
    Optional<OnlineCustomer> findByEmailIgnoreCase(String email);
    Optional<OnlineCustomer> findByPhone(String phone);
}
